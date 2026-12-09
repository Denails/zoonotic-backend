<?php

namespace Tests\Feature;

use App\Models\DataUpload;
use App\Models\User;
use App\Models\VaccinationSchedule;
use Database\Seeders\DemoSeeder;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\DatabaseTestCase;

/** The calls the web app (public/js/live.js) makes, without Python. */
class WebAppConnectionTest extends DatabaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->seed(DemoSeeder::class);
    }

    public function test_health_and_web_app_are_public(): void
    {
        $this->getJson('/api/health')->assertOk()->assertJson(['ok' => true, 'app' => 'zoonotic']);
        $r = $this->get('/')->assertOk();
        $this->assertStringContainsString('js/live.js', file_get_contents($r->baseResponse->getFile()->getPathname()));
    }

    public function test_login_returns_token_and_role(): void
    {
        $this->postJson('/api/login', ['login' => 'cho.admin', 'password' => 'Password123!'])
            ->assertOk()->assertJsonPath('user.role', 'administrator')->assertJsonStructure(['token']);
    }

    public function test_stored_data_and_upload_counts(): void
    {
        Sanctum::actingAs(User::where('username', 'cho.admin')->firstOrFail());
        $this->getJson('/api/admin/stored-data')->assertOk()
            ->assertJsonPath('ANIMAL_BITE.from', '2023-01')->assertJsonPath('ANIMAL_BITE.years.2023', 5405);
        $id = DataUpload::min('id');
        $this->getJson("/api/admin/uploads/$id")->assertOk()->assertJsonStructure(['upload', 'issues', 'counts' => ['error', 'warning', 'fixable']]);
    }

    public function test_train_settings_are_checked(): void
    {
        Sanctum::actingAs(User::where('username', 'cho.admin')->firstOrFail());
        $this->postJson('/api/admin/models/train', ['disease' => 'ANIMAL_BITE', 'params' => ['n_estimators' => 5, 'alert_threshold' => 1.5]])
            ->assertStatus(422)->assertJsonValidationErrors(['params.n_estimators', 'params.alert_threshold']);
    }

    public function test_staff_map_without_a_run_is_empty_not_an_error(): void
    {
        Sanctum::actingAs(User::where('username', 'centera.nurse')->firstOrFail());
        $this->getJson('/api/risk-map/predictive?disease=SALMONELLOSIS')->assertOk()->assertJsonPath('model', null)->assertJsonPath('barangays', []);
        $this->getJson('/api/my-alerts')->assertOk();
        $this->getJson('/api/admin/stored-data')->assertForbidden();
    }

    public function test_center_workspace_has_only_the_centers_records(): void
    {
        Sanctum::actingAs(User::where('username', 'centera.nurse')->firstOrFail());
        $r = $this->getJson('/api/center/workspace')->assertOk()->assertJsonStructure([
            'center' => ['id', 'name'], 'patients', 'cases', 'doses', 'staff', 'today',
            'lookups' => ['barangays', 'puroks', 'animals', 'medical_conditions'],
        ]);
        $center = $r->json('center.id');
        $this->assertNotEmpty($r->json('cases'));
        foreach ($r->json('cases') as $c) {
            $this->assertSame($center, $c['center_id']);
        }
        foreach ($r->json('doses') as $d) {
            $this->assertSame($center, $d['center_id']);
        }
        $bite = collect($r->json('cases'))->first(fn ($c) => $c['animal_bite_detail'] !== null);
        $this->assertNotEmpty($bite['exposure_types']);

        // another center's nurse sees none of them; CHO / CESU has no center workspace
        Sanctum::actingAs(User::where('username', 'cho.nurse')->firstOrFail());
        $other = $this->getJson('/api/center/workspace')->assertOk();
        $this->assertNotSame($center, $other->json('center.id'));
        $this->assertSame([], array_values(array_filter($other->json('cases'), fn ($c) => $c['center_id'] === $center)));
        Sanctum::actingAs(User::where('username', 'cho.admin')->firstOrFail());
        $this->getJson('/api/center/workspace')->assertForbidden();
    }

    public function test_undo_a_given_dose_on_the_same_day_only(): void
    {
        Sanctum::actingAs(User::where('username', 'centera.nurse')->firstOrFail());
        $dose = VaccinationSchedule::where('status', 'scheduled')->firstOrFail();
        $this->postJson("/api/vaccinations/{$dose->id}/given")->assertOk()->assertJsonPath('status', 'given');
        $this->postJson("/api/vaccinations/{$dose->id}/undo")->assertOk()->assertJsonPath('status', 'scheduled')->assertJsonPath('given_date', null);
        $this->postJson("/api/vaccinations/{$dose->id}/undo")->assertStatus(422);
    }
}
