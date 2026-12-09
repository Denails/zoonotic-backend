<?php

namespace App\Services\Medical;

/**
 * M10 and M11. Case classification from the case definitions in the forms.
 * Returns ['classification' => suspect|probable|confirmed|null, 'meets_definition' => bool, 'reason' => text].
 * A case that does not meet the suspect definition yet is saved as suspect
 * (as in the prototype) and the reason says what is missing.
 */
class CaseClassifier
{
    /**
     * M10 Leptospirosis. C = common findings, R = serious findings.
     * Suspect: fever in the past 2 weeks and (C >= 2 or R >= 1).
     * Confirmed: suspect + positive MAT or PCR. Probable: suspect + positive RDT,
     * or linked to a known case / the same exposure event.
     */
    public function leptospirosis(array $a): array
    {
        $c = count($a['common_findings'] ?? []);
        $r = count($a['serious_findings'] ?? []);
        $fever = (bool) ($a['fever'] ?? false);
        $positive = ($a['lab_result'] ?? null) === 'positive';
        $test = $a['lab_test'] ?? 'none';

        if (! ($fever && ($c >= 2 || $r >= 1))) {
            return $this->notYet('Needs fever in the past 2 weeks with 2 common findings or 1 serious finding.');
        }
        if ($positive && in_array($test, ['mat', 'pcr'], true)) {
            return $this->result('confirmed', 'Suspect case with a positive '.strtoupper($test).'.');
        }
        if ($positive && $test === 'rdt') {
            return $this->result('probable', 'Suspect case with a positive rapid test. MAT or PCR is needed to confirm.');
        }
        if (! empty($a['linked_to_case'])) {
            return $this->result('probable', 'Suspect case linked to a known case or the same exposure event.');
        }

        return $this->result('suspect', 'Fever with '.($r ? $r.' serious finding'.($r > 1 ? 's' : '') : $c.' common findings').'.');
    }

    /**
     * M11 Salmonellosis. N = number of symptoms.
     * Suspect: fever for 3 days or more and N >= 1.
     * Confirmed: suspect + positive blood or stool culture. Probable: suspect +
     * positive rapid test (e.g. Typhidot), or someone at home sick the same way.
     */
    public function salmonellosis(array $a): array
    {
        $n = count($a['symptoms'] ?? []);
        $fever = (bool) ($a['fever'] ?? false);
        $days = (int) ($a['fever_days'] ?? 0);
        $positive = ($a['lab_result'] ?? null) === 'positive';
        $test = $a['lab_test'] ?? 'none';

        if (! ($fever && $days >= 3 && $n >= 1)) {
            return $this->notYet('Needs fever for 3 days or more with at least one symptom.');
        }
        if ($positive && in_array($test, ['blood_culture', 'stool_culture'], true)) {
            return $this->result('confirmed', 'Suspect case with a positive '.str_replace('_', ' ', $test).'.');
        }
        if (! empty($a['rapid_test_positive'])) {
            return $this->result('probable', 'Suspect case with a positive rapid test. A culture is needed to confirm.');
        }
        if (! empty($a['others_sick_at_home'])) {
            return $this->result('probable', 'Suspect case with someone at home sick the same way.');
        }

        return $this->result('suspect', "Fever for $days days with $n symptom".($n > 1 ? 's' : '').'.');
    }

    private function result(string $class, string $reason): array
    {
        return ['classification' => $class, 'meets_definition' => true, 'reason' => $reason];
    }

    private function notYet(string $reason): array
    {
        return ['classification' => null, 'meets_definition' => false, 'reason' => 'Not a case yet. '.$reason];
    }
}
