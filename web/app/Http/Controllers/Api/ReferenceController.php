<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Lists the forms need (any signed-in user). */
class ReferenceController extends Controller
{
    public function barangays()
    {
        return DB::table('barangays')->where('is_active', true)->orderBy('name')
            ->get(['id', 'psgc_code', 'name', 'short_name', 'classification', 'centroid_lat', 'centroid_lng']);
    }

    public function puroks(Request $request)
    {
        $request->validate(['barangay_id' => ['required', 'integer', 'exists:barangays,id']]);

        return DB::table('puroks')->where('barangay_id', $request->integer('barangay_id'))->where('is_active', true)
            ->orderBy('name')->get(['id', 'barangay_id', 'name', 'is_sample', 'is_user_added']);
    }

    public function diseases()
    {
        return DB::table('diseases')->where('is_active', true)->orderBy('id')
            ->get(['id', 'code', 'name', 'pathogen_type', 'is_predicted', 'is_custom', 'map_color_hex', 'causative_agent', 'transmission', 'description']);
    }

    public function exposureTypes()
    {
        return DB::table('exposure_types')->where('is_active', true)->orderBy('sort_order')->get();
    }

    public function bodyRegions()
    {
        return DB::table('body_regions')->orderBy('sort_order')->get();
    }

    public function animals(Request $request)
    {
        $q = DB::table('animals as a')->orderBy('a.name')->select('a.id', 'a.name', 'a.is_custom');
        if ($request->filled('disease_id')) {
            $q->join('disease_animals as da', 'da.animal_id', '=', 'a.id')->where('da.disease_id', $request->integer('disease_id'));
        }

        return $q->get();
    }

    public function medicalConditions()
    {
        return DB::table('medical_conditions')->orderBy('name')->get();
    }

    public function symptoms(Request $request)
    {
        $locale = in_array($request->query('locale'), ['en', 'fil', 'ceb'], true) ? $request->query('locale') : 'en';

        return DB::table('symptoms as s')
            ->leftJoin('symptom_translations as t', fn ($j) => $j->on('t.symptom_id', '=', 's.id')->where('t.locale', '=', $locale))
            ->where('s.is_active', true)->orderBy('s.sort_order')
            ->get(['s.id', 's.code', 's.item_type', 't.label', 't.question']);
    }

    public function rabiesRegimens()
    {
        return DB::table('rabies_regimens')->get(['code', 'label', 'day_offsets', 'basis']);
    }

    public function diseaseVaccines(Request $request)
    {
        $request->validate(['disease_id' => ['required', 'integer']]);

        return DB::table('disease_vaccines')->where('disease_id', $request->integer('disease_id'))->where('is_active', true)
            ->orderBy('sort_order')->get();
    }

    public function diseaseFields(Request $request)
    {
        $request->validate(['disease_id' => ['required', 'integer']]);

        return DB::table('disease_form_fields')->where('disease_id', $request->integer('disease_id'))->where('is_active', true)
            ->orderBy('sort_order')->get()->map(function ($f) {
                $f->options = $f->options ? json_decode($f->options, true) : null;

                return $f;
            });
    }

    /** Accredited centers with hours (for transfers and the patient portal). */
    public function centers()
    {
        $centers = DB::table('centers as c')->join('barangays as b', 'b.id', '=', 'c.barangay_id')
            ->where('c.accreditation_status', 'accredited')->where('c.is_active', true)->orderBy('c.name')
            ->get(['c.id', 'c.name', 'c.center_type', 'c.ownership', 'c.is_bite_center', 'c.has_rig', 'b.name as barangay',
                'c.street_address', 'c.latitude', 'c.longitude', 'c.contact_number']);
        $hours = DB::table('center_operating_hours')->whereIn('center_id', $centers->pluck('id'))->orderBy('day_of_week')->get()->groupBy('center_id');

        return $centers->map(fn ($c) => (array) $c + ['hours' => $hours->get($c->id, collect())->values()]);
    }
}
