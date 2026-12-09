<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Disease;
use App\Models\DiseaseFormField;
use App\Models\DiseaseVaccine;
use App\Models\RabiesRegimen;
use App\Models\Symptom;
use App\Services\AuditLogger;
use App\Services\Medical\DoseScheduler;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Zoonotic Diseases module (CHO / CESU only). */
class DiseaseController extends Controller
{
    public function index()
    {
        return Disease::withCount(['diseaseFormFields', 'diseaseVaccines'])->orderBy('id')->get();
    }

    public function show(Disease $disease)
    {
        return $disease->load(['diseaseIcdCodes', 'diseaseSeverityRule', 'diseaseFormFields' => fn ($q) => $q->orderBy('sort_order'),
            'diseaseVaccines' => fn ($q) => $q->orderBy('sort_order')])->toArray() + [
                'symptoms' => DB::table('disease_symptoms as ds')->join('symptoms as s', 's.id', '=', 'ds.symptom_id')
                    ->leftJoin('symptom_translations as t', fn ($j) => $j->on('t.symptom_id', '=', 's.id')->where('t.locale', '=', 'en'))
                    ->where('ds.disease_id', $disease->id)->orderBy('s.sort_order')
                    ->get(['s.id', 's.code', 't.label', 'ds.is_key_sign', 'ds.is_red_flag', 'ds.severity', 'ds.severity_basis']),
                'animals' => DB::table('disease_animals as da')->join('animals as a', 'a.id', '=', 'da.animal_id')
                    ->where('da.disease_id', $disease->id)->orderBy('a.name')->get(['a.id', 'a.name']),
            ];
    }

    /** A disease the CHO adds (is_custom). It gets a New case form from its fields. */
    public function store(Request $request)
    {
        $data = $request->validate($this->rules());
        $code = substr(Str::upper(Str::snake(preg_replace('/[^A-Za-z0-9 ]/', ' ', Str::ascii($data['name'])))), 0, 27);
        $base = $code;
        for ($i = 2; Disease::where('code', $code)->exists(); $i++) {
            $code = $base.'_'.$i;
        }
        $disease = Disease::create($data + [
            'code' => $code, 'is_custom' => true, 'is_predicted' => false,
            'created_by' => $request->user()->id,
        ]);

        return response()->json($disease, 201);
    }

    public function update(Request $request, Disease $disease)
    {
        $disease->update($request->validate($this->rules(true) + ['is_active' => ['boolean'], 'is_predicted' => ['boolean']]));

        return $disease;
    }

    /** Replace the disease's symptom list (A1 weights: key sign = 2) with severity and basis (M9). */
    public function syncSymptoms(Request $request, Disease $disease)
    {
        $data = $request->validate([
            'symptoms' => ['present', 'array'],
            'symptoms.*.code' => ['required_without:symptoms.*.label', 'nullable', 'string', 'max:50'],
            'symptoms.*.label' => ['required_without:symptoms.*.code', 'nullable', 'string', 'max:150'],
            'symptoms.*.is_key_sign' => ['boolean'],
            'symptoms.*.is_red_flag' => ['boolean'],
            'symptoms.*.severity' => [Rule::in(['mild', 'moderate', 'severe'])],
            'symptoms.*.severity_basis' => ['nullable', 'string'],
        ]);
        DB::transaction(function () use ($data, $disease) {
            DB::table('disease_symptoms')->where('disease_id', $disease->id)->delete();
            foreach ($data['symptoms'] as $s) {
                $code = $s['code'] ?? substr(Str::snake(preg_replace('/[^A-Za-z0-9 ]/', ' ', Str::ascii($s['label']))), 0, 50);
                $symptom = Symptom::firstOrCreate(['code' => $code], ['item_type' => 'symptom', 'is_custom' => true]);
                if (! empty($s['label'])) {
                    DB::table('symptom_translations')->updateOrInsert(['symptom_id' => $symptom->id, 'locale' => 'en'], ['label' => $s['label']]);
                }
                DB::table('disease_symptoms')->insert([
                    'disease_id' => $disease->id, 'symptom_id' => $symptom->id, 'weight' => ($s['is_key_sign'] ?? false) ? 2 : 1,
                    'is_key_sign' => $s['is_key_sign'] ?? false, 'is_red_flag' => $s['is_red_flag'] ?? false,
                    'severity' => $s['severity'] ?? 'mild', 'severity_basis' => $s['severity_basis'] ?? null,
                ]);
            }
        });
        AuditLogger::log('disease_symptoms_updated', $disease, null, ['count' => count($data['symptoms'])]);

        return $this->show($disease->refresh());
    }

    public function syncAnimals(Request $request, Disease $disease)
    {
        $data = $request->validate(['animal_ids' => ['present', 'array'], 'animal_ids.*' => ['integer', 'exists:animals,id']]);
        DB::transaction(function () use ($data, $disease, $request) {
            DB::table('disease_animals')->where('disease_id', $disease->id)->delete();
            foreach ($data['animal_ids'] as $id) {
                DB::table('disease_animals')->insert(['disease_id' => $disease->id, 'animal_id' => $id, 'placed_by' => $request->user()->id, 'placed_at' => now()]);
            }
        });

        return $this->show($disease);
    }

    public function storeField(Request $request, Disease $disease)
    {
        $field = $disease->diseaseFormFields()->create($request->validate($this->fieldRules()) + ['created_by' => $request->user()->id]);

        return response()->json($field, 201);
    }

    public function updateField(Request $request, Disease $disease, DiseaseFormField $field)
    {
        abort_unless($field->disease_id === $disease->id, 404);
        $field->update($request->validate($this->fieldRules(true) + ['is_active' => ['boolean']]));

        return $field;
    }

    public function storeVaccine(Request $request, Disease $disease)
    {
        $vaccine = $disease->diseaseVaccines()->create($request->validate($this->vaccineRules()));

        return response()->json($vaccine->toArray() + ['parsed_days' => DoseScheduler::parseDays($vaccine->schedule_days)], 201);
    }

    public function updateVaccine(Request $request, Disease $disease, DiseaseVaccine $vaccine)
    {
        abort_unless($vaccine->disease_id === $disease->id, 404);
        $vaccine->update($request->validate($this->vaccineRules(true) + ['is_active' => ['boolean']]));

        return $vaccine;
    }

    /** M3: the CHO / CESU can edit the rabies dose days. */
    public function updateRegimen(Request $request, string $code)
    {
        $regimen = RabiesRegimen::findOrFail($code);
        $data = $request->validate([
            'day_offsets' => ['required', 'string', 'max:50', 'regex:/^\s*0\s*(,\s*\d{1,3}\s*)*$/'],
            'label' => ['sometimes', 'string', 'max:150'],
            'basis' => ['nullable', 'string', 'max:255'],
        ], ['day_offsets.regex' => 'Write the days separated by commas, starting with 0, e.g. 0, 3, 7, 28.']);
        $data['day_offsets'] = implode(',', DoseScheduler::parseDays($data['day_offsets']));
        $regimen->update($data + ['updated_by' => $request->user()->id]);

        return $regimen;
    }

    private function rules(bool $update = false): array
    {
        $req = $update ? 'sometimes' : 'required';

        return [
            'name' => [$req, 'string', 'max:100'],
            'pathogen_type' => [$req, Rule::in(['viral', 'bacterial', 'parasitic', 'exposure'])],
            'map_color_hex' => ['nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'in_study' => ['boolean'],
            'causative_agent' => ['nullable', 'string', 'max:150'],
            'transmission' => ['nullable', 'string', 'max:500'],
            'description' => ['nullable', 'string'],
        ];
    }

    private function fieldRules(bool $update = false): array
    {
        $req = $update ? 'sometimes' : 'required';

        return [
            'label' => [$req, 'string', 'max:255'],
            'field_type' => [$req, Rule::in(['text', 'textarea', 'number', 'date', 'yes_no', 'choice', 'multi_choice'])],
            'options' => ['nullable', 'array', 'required_if:field_type,choice,multi_choice'],
            'options.*' => ['string', 'max:100'],
            'is_required' => ['boolean'],
            'help_text' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['integer', 'min:0'],
        ];
    }

    private function vaccineRules(bool $update = false): array
    {
        $req = $update ? 'sometimes' : 'required';

        return [
            'name' => [$req, 'string', 'max:150'],
            'kind' => [$req, Rule::in(['vaccine', 'immune_globulin', 'medicine', 'other'])],
            'route_dose' => ['nullable', 'string', 'max:255'],
            'schedule_days' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:500'],
            'sort_order' => ['integer', 'min:0'],
        ];
    }
}
