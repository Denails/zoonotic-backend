<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Medical\SymptomMatcher;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Symptom Checker (A1 match score, M9 severity). Staff only; decision support, not a diagnosis. */
class SymptomCheckerController extends Controller
{
    public function __invoke(Request $request, SymptomMatcher $matcher)
    {
        $data = $request->validate([
            'symptoms' => ['required', 'array', 'min:1'],
            'symptoms.*' => ['string', Rule::exists('symptoms', 'code')],
            'locale' => ['sometimes', Rule::in(['en', 'fil', 'ceb'])],
        ]);

        return ['results' => $matcher->rank($data['symptoms'], $data['locale'] ?? 'en'), 'disclaimer' => self::DISCLAIMER];
    }
}
