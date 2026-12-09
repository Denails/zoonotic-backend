<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table animal_bite_details).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Animal bite / rabies exposure details (based on the ABTC registry and IBCM).
     */
    public function up(): void
    {
        Schema::create('animal_bite_details', function (Blueprint $table) {
            $table->unsignedBigInteger('case_report_id')->primary();
            $table->date('incident_date');                                          // "Date of incident" (was exposure_date)
            $table->time('incident_time')->nullable();
            $table->unsignedBigInteger('incident_barangay_id')->nullable();         // where it happened
            $table->unsignedBigInteger('incident_purok_id')->nullable();
            $table->string('incident_place', 255)->nullable();                      // e.g. 'in front of the house'
            $table->text('incident_description')->nullable();
            $table->enum('provoked', ['provoked', 'unprovoked', 'unknown'])->default('unknown');
            $table->enum('skin_broken', ['yes', 'no'])->nullable();                 // asked for bites
            $table->enum('bled_spontaneously', ['yes', 'no'])->nullable();          // asked for scratches
            $table->boolean('multiple_wounds')->default(false);
            $table->boolean('wound_washed')->nullable();
            $table->enum('auto_category', ['I', 'II', 'III']);                      // computed from exposures and wound sites
            $table->enum('exposure_category', ['I', 'II', 'III']);                  // final category (= auto unless overridden)
            $table->boolean('category_overridden')->default(false);
            $table->string('override_reason', 500)->nullable();                     // required by the app when overridden
            $table->boolean('needs_treatment')->default(true);                      // FALSE for Category I (wash only)
            $table->unsignedBigInteger('category_confirmed_by')->nullable();        // nurse who confirmed or changed it
            $table->timestamp('category_confirmed_at')->nullable();
            $table->unsignedBigInteger('animal_id')->nullable();                    // biting animal
            $table->string('animal_other', 100)->nullable();                        // when the animal is not in the list
            $table->enum('animal_ownership', ['owned', 'neighbor', 'stray', 'wild', 'unknown'])->default('unknown');
            $table->enum('animal_vaccinated_12m', ['yes', 'no', 'unknown'])->default('unknown');
            $table->enum('animal_observable_14d', ['yes', 'no', 'unknown'])->default('unknown');
            $table->enum('animal_behaving_normally', ['yes', 'no', 'unknown'])->default('unknown');
            $table->enum('animal_status', ['alive', 'died', 'killed', 'lost', 'unknown'])->default('unknown');
            $table->enum('prior_vaccination', ['none', 'prep_complete', 'pep_complete', 'incomplete'])->default('none');
            $table->date('prior_vaccination_date')->nullable();
            $table->string('drug_allergy', 255)->nullable();
            $table->enum('regimen', ['pep_id', 'pep_im', 'booster', 'observe_only', 'none']);
            $table->string('vaccine_brand', 100)->nullable();                       // PCECV / PVRV brand
            $table->enum('vaccine_route', ['ID', 'IM'])->nullable();
            $table->enum('rig_type', ['none', 'HRIG', 'ERIG', 'not_indicated', 'not_available'])->default('not_indicated');
            $table->decimal('rig_dose_iu', 8, 1)->nullable();                       // HRIG 20 IU/kg, ERIG 40 IU/kg
            $table->enum('erig_skin_test', ['negative', 'positive', 'not_done'])->nullable();
            $table->enum('tetanus_given', ['tt', 'td', 'tig', 'none', 'up_to_date'])->nullable();
            $table->boolean('antibiotics_given')->default(false);
            $table->string('antibiotics_reason', 255)->nullable();
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE animal_bite_details ADD CONSTRAINT chk_abd_override CHECK (category_overridden = FALSE OR override_reason IS NOT NULL)');
    }

    public function down(): void
    {
        Schema::dropIfExists('animal_bite_details');
    }
};
