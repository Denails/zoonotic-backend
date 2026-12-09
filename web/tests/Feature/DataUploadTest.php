<?php

namespace Tests\Feature;

use App\Models\Role;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\DatabaseTestCase;

/** The v4 upload checks, the suggested fixes and publishing. */
class DataUploadTest extends DatabaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->actingAsRole(Role::ADMIN);
    }

    private function csv(string $path, string $name = 'counts.csv'): UploadedFile
    {
        return new UploadedFile($path, $name, 'text/csv', null, true);
    }

    private function tmpCsv(string $text): string
    {
        $f = tempnam(sys_get_temp_dir(), 'csv');
        file_put_contents($f, $text);

        return $f;
    }

    public function test_file_with_mistakes_shows_every_issue(): void
    {
        $r = $this->post('/api/admin/uploads', ['file' => $this->csv(base_path('tests/fixtures/sample_with_mistakes.csv'))], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('upload.status', 'needs_review');
        $id = $r->json('upload.id');
        $issues = collect($this->getJson("/api/admin/uploads/$id?severity=error")->json('issues.data'));
        $messages = $issues->pluck('message')->join("\n");

        $this->assertStringContainsString('"Labanggal" is not one of the 26 barangays of General Santos City. Did you mean Labangal?', $messages);
        $this->assertStringContainsString('Cases must be a whole number', $messages);          // -3 and 12.5
        $this->assertStringContainsString('Cases is blank', $messages);
        $this->assertStringContainsString('Month must be 1 to 12', $messages);
        $this->assertStringContainsString('cannot be more than all cases', $messages);
        $this->assertStringContainsString('"Dengue" is not a disease in the study', $messages);
        $this->assertStringContainsString('"Poblacion" is not one of the 26 barangays', $messages);
        $this->assertStringContainsString('Same barangay, month and disease as row', $messages);
        $this->assertStringNotContainsString('San Isidro', $messages);    // "Brgy. San Isidro" is accepted
        $this->assertSame(9, $issues->count());

        // the same file again is refused
        $this->post('/api/admin/uploads', ['file' => $this->csv(base_path('tests/fixtures/sample_with_mistakes.csv'))], ['Accept' => 'application/json'])
            ->assertStatus(422)->assertJsonValidationErrors('file');

        // apply the suggested name, then publish the valid rows
        $this->postJson("/api/admin/uploads/$id/apply-suggestions")->assertOk();
        $this->assertDatabaseHas('upload_validation_issues', ['data_upload_id' => $id, 'raw_value' => 'Labanggal', 'resolution' => 'corrected']);
        $up = $this->postJson("/api/admin/uploads/$id/publish")->assertOk()->assertJsonPath('status', 'published');
        $this->assertSame(2263 - 8, $up->json('rows_added'));    // 2263 data rows, 8 rows with errors left out
        $this->assertSame(8, $up->json('rows_skipped'));
        $this->postJson("/api/admin/uploads/$id/publish")->assertStatus(422);
    }

    public function test_missing_columns_and_corrections_replace_stored_months(): void
    {
        $this->post('/api/admin/uploads', ['file' => $this->csv($this->tmpCsv("barangay,year,cases\nBula,2025,3\n"))], ['Accept' => 'application/json'])
            ->assertStatus(422)->assertJsonValidationErrors('file');

        $first = $this->tmpCsv("barangay,year,month,disease,cases,cat3_cases\nBula,2025,1,T14.1,10,4\nLagao,2025,January,Rabies,5,\n");
        $id = $this->post('/api/admin/uploads', ['file' => $this->csv($first)], ['Accept' => 'application/json'])->json('upload.id');
        $this->postJson("/api/admin/uploads/$id/publish")->assertJsonPath('rows_added', 2)->assertJsonPath('rows_replaced', 0);

        $second = $this->tmpCsv("Barangay,Year,Month,Disease,Cases\nBula,2025,1,Animal bite,12\nLagao,2025,1,rabies,5\nBula,2025,1,A27,1\n");
        $r = $this->post('/api/admin/uploads', ['file' => $this->csv($second)], ['Accept' => 'application/json'])->assertCreated();
        $this->assertStringContainsString('Already stored with 10 cases. Publishing replaces it with 12.', collect($r->json('issues.data'))->pluck('message')->join(' '));
        $this->postJson('/api/admin/uploads/'.$r->json('upload.id').'/publish')->assertJsonPath('rows_added', 1)->assertJsonPath('rows_replaced', 1);
        $this->assertSame(12, (int) \DB::table('case_counts')->where('barangay_id', $this->brgy('Bula'))->where('disease_id', 1)->value('case_count'));
        $this->assertSame(17, (int) \DB::table('v_yearly_cases')->where('disease_id', 1)->where('period_year', 2025)->sum('total_cases'));
    }

    public function test_nurses_cannot_upload(): void
    {
        $this->actingAsRole(Role::NURSE, $this->makeCenter()->id);
        $this->post('/api/admin/uploads', [], ['Accept' => 'application/json'])->assertForbidden();
    }
}
