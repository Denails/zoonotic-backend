<?php

use App\Http\Controllers\Api\Admin;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Center;
use App\Http\Controllers\Api\MyAlertsController;
use App\Http\Controllers\Api\Portal\ScheduleController;
use App\Http\Controllers\Api\ReferenceController;
use App\Http\Controllers\Api\RiskMapController;
use App\Http\Controllers\Api\SymptomCheckerController;
use Illuminate\Support\Facades\Route;

/*
| API (prefix /api). Sign in with POST /api/login, then send
| "Authorization: Bearer <token>" with every request.
| Roles: administrator (CHO / CESU), co_admin (center owner), nurse, patient.
| The full list with examples is in docs/API.md.
*/

Route::post('login', [AuthController::class, 'login'])->middleware('throttle:login');

// The web app calls this first to know it is talking to this server.
Route::get('health', fn () => [
    'ok' => true,
    'app' => 'zoonotic',
    'time' => now()->toIso8601String(),
    'demo_accounts' => (bool) config('app.demo_accounts_on_login'),
]);

Route::middleware(['auth:sanctum', 'role', 'throttle:api'])->group(function () {
    Route::post('logout', [AuthController::class, 'logout']);
    Route::get('me', [AuthController::class, 'me']);

    // ---- lists for forms (any signed-in user) -------------------------
    Route::prefix('reference')->controller(ReferenceController::class)->group(function () {
        Route::get('barangays', 'barangays');
        Route::get('puroks', 'puroks');
        Route::get('diseases', 'diseases');
        Route::get('exposure-types', 'exposureTypes');
        Route::get('body-regions', 'bodyRegions');
        Route::get('animals', 'animals');
        Route::get('medical-conditions', 'medicalConditions');
        Route::get('symptoms', 'symptoms');
        Route::get('rabies-regimens', 'rabiesRegimens');
        Route::get('disease-vaccines', 'diseaseVaccines');
        Route::get('disease-fields', 'diseaseFields');
        Route::get('centers', 'centers');
    });

    // ---- all staff ------------------------------------------------------
    Route::middleware('role:administrator,co_admin,nurse')->group(function () {
        Route::get('risk-map/predictive', [RiskMapController::class, 'predictive']);
        Route::get('risk-map/descriptive', [RiskMapController::class, 'descriptive']);
        Route::get('risk-map/trend', [RiskMapController::class, 'trend']);
        Route::post('symptom-checker', SymptomCheckerController::class);
        Route::get('my-alerts', [MyAlertsController::class, 'index']);
        Route::post('my-alerts/{alert}/read', [MyAlertsController::class, 'read'])->whereNumber('alert');
    });

    // ---- CHO / CESU (Admin) --------------------------------------------
    Route::middleware('role:administrator')->prefix('admin')->group(function () {
        Route::get('centers', [Admin\CenterController::class, 'index']);
        Route::post('centers', [Admin\CenterController::class, 'store']);
        Route::get('centers/{center}', [Admin\CenterController::class, 'show']);
        Route::put('centers/{center}', [Admin\CenterController::class, 'update']);
        Route::post('centers/{center}/accreditation', [Admin\CenterController::class, 'accreditation']);
        Route::post('centers/{center}/co-admin', [Admin\CenterController::class, 'createCoAdmin']);

        Route::get('users', [Admin\UserController::class, 'index']);
        Route::post('users/{user}/active', [Admin\UserController::class, 'setActive']);

        Route::get('diseases', [Admin\DiseaseController::class, 'index']);
        Route::post('diseases', [Admin\DiseaseController::class, 'store']);
        Route::get('diseases/{disease}', [Admin\DiseaseController::class, 'show']);
        Route::put('diseases/{disease}', [Admin\DiseaseController::class, 'update']);
        Route::put('diseases/{disease}/symptoms', [Admin\DiseaseController::class, 'syncSymptoms']);
        Route::put('diseases/{disease}/animals', [Admin\DiseaseController::class, 'syncAnimals']);
        Route::post('diseases/{disease}/fields', [Admin\DiseaseController::class, 'storeField']);
        Route::put('diseases/{disease}/fields/{field}', [Admin\DiseaseController::class, 'updateField']);
        Route::post('diseases/{disease}/vaccines', [Admin\DiseaseController::class, 'storeVaccine']);
        Route::put('diseases/{disease}/vaccines/{vaccine}', [Admin\DiseaseController::class, 'updateVaccine']);
        Route::put('rabies-regimens/{code}', [Admin\DiseaseController::class, 'updateRegimen']);

        Route::get('uploads/template', [Admin\DataUploadController::class, 'template']);
        Route::get('stored-data', [Admin\DataUploadController::class, 'stored']);
        Route::get('uploads', [Admin\DataUploadController::class, 'index']);
        Route::post('uploads', [Admin\DataUploadController::class, 'store']);
        Route::get('uploads/{upload}', [Admin\DataUploadController::class, 'show']);
        Route::post('uploads/{upload}/apply-suggestions', [Admin\DataUploadController::class, 'applySuggestions']);
        Route::post('uploads/{upload}/publish', [Admin\DataUploadController::class, 'publish']);
        Route::post('uploads/{upload}/reject', [Admin\DataUploadController::class, 'reject']);

        Route::get('center-reports', [Center\MonthlyReportController::class, 'index']);
        Route::get('center-reports/{report}', [Center\MonthlyReportController::class, 'show']);
        Route::post('center-reports/{report}/review', [Center\MonthlyReportController::class, 'review']);

        Route::get('models', [Admin\ModelController::class, 'index']);
        Route::post('models/train', [Admin\ModelController::class, 'train']);
        Route::get('models/{model}', [Admin\ModelController::class, 'show']);
        Route::post('models/{model}/activate', [Admin\ModelController::class, 'activate']);
        Route::post('models/{model}/archive', [Admin\ModelController::class, 'archive']);

        Route::get('prediction-runs', [Admin\PredictionRunController::class, 'index']);
        Route::post('prediction-runs', [Admin\PredictionRunController::class, 'store']);
        Route::get('prediction-runs/{run}', [Admin\PredictionRunController::class, 'show']);
        Route::post('prediction-runs/{run}/publish', [Admin\PredictionRunController::class, 'publish']);
        Route::post('prediction-runs/{run}/unpublish', [Admin\PredictionRunController::class, 'unpublish']);

        Route::get('alerts', [Admin\AlertController::class, 'index']);
        Route::post('alerts/{alert}/send', [Admin\AlertController::class, 'send']);
        Route::post('alerts/{alert}/review', [Admin\AlertController::class, 'review']);
        Route::get('alert-designations', [Admin\AlertController::class, 'designations']);
        Route::post('alert-designations', [Admin\AlertController::class, 'storeDesignation']);
        Route::delete('alert-designations/{id}', [Admin\AlertController::class, 'destroyDesignation'])->whereNumber('id');

        Route::get('audit-logs', [Admin\AuditLogController::class, 'index']);
        Route::get('cases', [Center\CaseController::class, 'index']);
        Route::get('cases/{case}', [Center\CaseController::class, 'show']);
    });

    // ---- Co-Admin only ----------------------------------------------------
    Route::middleware('role:co_admin')->group(function () {
        Route::get('center/nurses', [Center\StaffController::class, 'index']);
        Route::post('center/nurses', [Center\StaffController::class, 'store']);
        Route::put('center/nurses/{nurse}', [Center\StaffController::class, 'update']);
        Route::post('center/nurses/{nurse}/active', [Center\StaffController::class, 'setActive']);
        Route::post('transfers/{transfer}/accept', [Center\TransferController::class, 'accept']);
        Route::post('transfers/{transfer}/decline', [Center\TransferController::class, 'decline']);
    });

    // ---- Co-Admin or CHO / CESU: verify cases -----------------------------
    Route::middleware('role:administrator,co_admin')->group(function () {
        Route::post('cases/{case}/verify', [Center\CaseController::class, 'verify']);
        Route::post('cases/{case}/return', [Center\CaseController::class, 'returnCase']);
    });

    // ---- center staff (Co-Admin and nurse) -------------------------------
    Route::middleware('role:co_admin,nurse')->group(function () {
        Route::get('center/workspace', Center\WorkspaceController::class);
        Route::get('patients', [Center\PatientController::class, 'index']);
        Route::post('patients', [Center\PatientController::class, 'store']);
        Route::get('patients/{patient}', [Center\PatientController::class, 'show']);
        Route::put('patients/{patient}', [Center\PatientController::class, 'update']);
        Route::post('patients/{patient}/portal-account', [Center\PatientController::class, 'createPortalAccount']);

        Route::get('transfers', [Center\TransferController::class, 'index']);
        Route::post('transfers', [Center\TransferController::class, 'store']);
        Route::post('transfers/{transfer}/cancel', [Center\TransferController::class, 'cancel']);

        Route::get('cases', [Center\CaseController::class, 'index']);
        Route::get('cases/{case}', [Center\CaseController::class, 'show']);
        Route::post('rabies/assess', [Center\CaseController::class, 'assessRabies']);
        Route::post('cases/rabies', [Center\CaseController::class, 'storeRabies']);
        Route::post('cases/leptospirosis', [Center\CaseController::class, 'storeLeptospirosis']);
        Route::post('cases/salmonellosis', [Center\CaseController::class, 'storeSalmonellosis']);
        Route::post('cases/custom/{disease}', [Center\CaseController::class, 'storeCustom']);
        Route::post('cases/{case}/submit', [Center\CaseController::class, 'submit']);

        Route::get('vaccinations', [Center\VaccinationController::class, 'index']);
        Route::post('vaccinations/{dose}/given', [Center\VaccinationController::class, 'given']);
        Route::post('vaccinations/{dose}/missed', [Center\VaccinationController::class, 'missed']);
        Route::post('vaccinations/{dose}/reschedule', [Center\VaccinationController::class, 'reschedule']);
        Route::post('vaccinations/{dose}/remind', [Center\VaccinationController::class, 'remind']);
        Route::post('vaccinations/{dose}/undo', [Center\VaccinationController::class, 'undo']);

        Route::get('center/reports', [Center\MonthlyReportController::class, 'index']);
        Route::post('center/reports', [Center\MonthlyReportController::class, 'store']);
        Route::get('center/reports/{report}', [Center\MonthlyReportController::class, 'show']);
        Route::post('center/reports/{report}/submit', [Center\MonthlyReportController::class, 'submit']);
    });

    // ---- patient portal ---------------------------------------------------
    Route::middleware('role:patient')->prefix('portal')->group(function () {
        Route::get('schedule', ScheduleController::class);
    });
});
