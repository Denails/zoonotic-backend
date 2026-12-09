<?php

namespace Tests\Feature;

use App\Models\Role;
use Tests\DatabaseTestCase;

class AuthAndAccessTest extends DatabaseTestCase
{
    public function test_login_with_username_or_email_returns_a_token(): void
    {
        $u = $this->makeUser(Role::ADMIN);
        $this->postJson('/api/login', ['login' => $u->username, 'password' => 'Password123!'])
            ->assertOk()->assertJsonPath('user.role', 'administrator')->assertJsonStructure(['token']);
        $token = $this->postJson('/api/login', ['login' => $u->email, 'password' => 'Password123!'])->json('token');

        $this->withToken($token)->getJson('/api/me')->assertOk()->assertJsonPath('id', $u->id);
        $this->assertNotNull($u->fresh()->last_login_at);
        $this->assertDatabaseHas('audit_logs', ['action' => 'login', 'user_id' => $u->id]);
    }

    public function test_wrong_password_and_inactive_account_are_refused(): void
    {
        $u = $this->makeUser(Role::NURSE);
        $this->postJson('/api/login', ['login' => $u->username, 'password' => 'nope'])->assertStatus(422);
        $u->update(['is_active' => false]);
        $this->postJson('/api/login', ['login' => $u->username, 'password' => 'Password123!'])->assertStatus(422);
        $this->assertDatabaseHas('audit_logs', ['action' => 'login_failed']);
    }

    public function test_audit_log_never_stores_the_password(): void
    {
        $this->makeUser(Role::NURSE);
        $this->assertStringNotContainsString('password', (string) \DB::table('audit_logs')->where('auditable_type', 'users')->value('new_values'));
    }

    public function test_guests_get_401_and_roles_are_kept_apart(): void
    {
        $this->getJson('/api/admin/centers')->assertUnauthorized();

        $center = $this->makeCenter();
        $this->actingAsRole(Role::NURSE, $center->id);
        $this->getJson('/api/admin/centers')->assertForbidden();
        $this->getJson('/api/patients')->assertOk();
        $this->getJson('/api/portal/schedule')->assertForbidden();

        $this->actingAsRole(Role::PATIENT);
        $this->getJson('/api/patients')->assertForbidden();
        $this->getJson('/api/risk-map/predictive?disease=ANIMAL_BITE')->assertForbidden();
    }

    public function test_staff_cannot_open_another_centers_patient(): void
    {
        $a = $this->makeCenter('A');
        $b = $this->makeCenter('B');
        $nurseA = $this->makeUser(Role::NURSE, $a->id);
        $patientA = $this->makePatient($nurseA, $a->id);

        $this->actingAsRole(Role::NURSE, $b->id);
        $this->getJson("/api/patients/{$patientA->id}")->assertForbidden();
        $this->getJson('/api/patients')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_cho_accredits_a_center_and_creates_its_co_admin_who_adds_a_nurse(): void
    {
        $this->actingAsRole(Role::ADMIN);
        $id = $this->postJson('/api/admin/centers', [
            'name' => 'New ABTC', 'center_type' => 'abtc', 'ownership' => 'private', 'barangay_id' => $this->brgy('Bula'),
            'latitude' => 6.09, 'longitude' => 125.16, 'owner_name' => 'Owner Name', 'owner_mobile' => '09170000009',
            'hours' => [['day_of_week' => 1, 'open_time' => '08:00', 'close_time' => '17:00']],
        ])->assertCreated()->assertJsonPath('accreditation_status', 'pending')->json('id');

        $this->postJson("/api/admin/centers/$id/accreditation", ['accreditation_status' => 'accredited'])->assertStatus(422);
        $this->postJson("/api/admin/centers/$id/accreditation", ['accreditation_status' => 'accredited',
            'doh_accreditation_no' => 'LTO-1', 'accreditation_valid_until' => now()->addYear()->toDateString()])->assertOk();

        $owner = ['first_name' => 'Owner', 'last_name' => 'One', 'sex' => 'female', 'birthdate' => '1980-01-01',
            'email' => 'owner1@example.test', 'username' => 'owner1', 'mobile_number' => '09170000010'];
        $this->postJson("/api/admin/centers/$id/co-admin", ['birthdate' => now()->subYears(17)->toDateString()] + $owner)
            ->assertStatus(422)->assertJsonValidationErrors('birthdate');   // M6: staff must be 18+
        $temp = $this->postJson("/api/admin/centers/$id/co-admin", $owner)->assertCreated()->json('temporary_password');

        $token = $this->postJson('/api/login', ['login' => 'owner1', 'password' => $temp])->assertOk()->json('token');
        $this->withToken($token)->postJson('/api/center/nurses', ['first_name' => 'Nurse', 'last_name' => 'Two', 'sex' => 'male',
            'birthdate' => '1995-01-01', 'email' => 'nurse2@example.test', 'mobile_number' => '0917', 'prc_license_no' => '1234567',
            'password' => 'Password123!'])->assertCreated()->assertJsonPath('user.center_id', $id);
    }
}
