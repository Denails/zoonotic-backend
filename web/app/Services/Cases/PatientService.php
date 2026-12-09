<?php

namespace App\Services\Cases;

use App\Models\Patient;
use App\Models\User;
use App\Services\CodeGenerator;
use App\Services\Medical\PatientRules;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Patient registration at a center (walk-in), with guardian (M6) and medical history. */
class PatientService
{
    public function register(User $by, int $centerId, array $data): Patient
    {
        if (PatientRules::needsGuardian($data['birthdate']) && empty($data['guardian'])) {
            throw ValidationException::withMessages(['guardian' => 'A guardian is required for a patient younger than 18.']);
        }

        return DB::transaction(function () use ($by, $centerId, $data) {
            $patient = Patient::create(collect($data)->except(['guardian', 'medical_condition_ids'])->all() + [
                'patient_code' => CodeGenerator::patientCode(),
                'registered_center_id' => $centerId,
                'registered_by' => $by->id,
                'vitals_taken_at' => now(),
            ]);
            if (! empty($data['guardian'])) {
                $patient->patientGuardians()->create($data['guardian'] + ['is_primary' => true]);
            }
            $this->syncConditions($patient, $data['medical_condition_ids'] ?? []);

            return $patient;
        });
    }

    public function update(Patient $patient, array $data): Patient
    {
        return DB::transaction(function () use ($patient, $data) {
            $patient->update(collect($data)->except(['guardian', 'medical_condition_ids'])->all());
            if (array_key_exists('guardian', $data) && $data['guardian']) {
                $primary = $patient->patientGuardians()->where('is_primary', true)->first();
                $primary ? $primary->update($data['guardian']) : $patient->patientGuardians()->create($data['guardian'] + ['is_primary' => true]);
            }
            if (array_key_exists('medical_condition_ids', $data)) {
                $this->syncConditions($patient, $data['medical_condition_ids'] ?? []);
            }

            return $patient->refresh();
        });
    }

    public function syncConditions(Patient $patient, array $ids): void
    {
        DB::table('patient_medical_conditions')->where('patient_id', $patient->id)->whereNotIn('medical_condition_id', $ids ?: [0])->delete();
        foreach ($ids as $id) {
            DB::table('patient_medical_conditions')->insertOrIgnore(['patient_id' => $patient->id, 'medical_condition_id' => $id, 'noted_at' => now()->toDateString()]);
        }
    }

    public static function isImmunocompromised(int $patientId): bool
    {
        return DB::table('patient_medical_conditions as pmc')
            ->join('medical_conditions as mc', 'mc.id', '=', 'pmc.medical_condition_id')
            ->where('pmc.patient_id', $patientId)->where('mc.is_immunocompromising', true)->exists();
    }

    /** Patient as shown to center staff, with the computed flags (M6, M7). */
    /** What CHO / CESU sees on a case: no name, birthdate, contact, guardian or street address (RA 10173). */
    public static function deidentified(Patient $p): array
    {
        return [
            'id' => $p->id,
            'patient_code' => $p->patient_code,
            'registered_center_id' => $p->registered_center_id,
            'sex' => $p->sex,
            'age' => PatientRules::age($p->birthdate),
            'barangay_id' => $p->barangay_id,
            'weight_kg' => $p->weight_kg,
            'temperature_c' => $p->temperature_c,
            'needs_guardian' => PatientRules::needsGuardian($p->birthdate),
            'has_fever' => PatientRules::hasFever($p->temperature_c),
        ];
    }

    public static function present(Patient $p): array
    {
        return $p->toArray() + [
            'age' => PatientRules::age($p->birthdate),
            'needs_guardian' => PatientRules::needsGuardian($p->birthdate),
            'has_fever' => PatientRules::hasFever($p->temperature_c),
        ];
    }
}
