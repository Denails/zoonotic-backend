<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table diseases).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Diseases / conditions in scope. Animal bite exposure is kept separate
     * from confirmed rabies because the CHO data counts bites (ICD-10 T14.1).
     */
    public function up(): void
    {
        Schema::create('diseases', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique('code');                             // 'ANIMAL_BITE','RABIES','LEPTO','SALMONELLA'
            $table->string('name', 100);
            $table->enum('pathogen_type', ['viral', 'bacterial', 'parasitic', 'exposure']);
            $table->boolean('is_predicted')->default(true);                         // has its own XGBoost model
            $table->char('map_color_hex', 7)->nullable();                           // legend color on the dashboard
            $table->boolean('in_study')->default(true);                             // one of the 3 diseases the paper covers
            $table->string('causative_agent', 150)->nullable();                     // e.g. 'Virus (Lyssavirus)'
            $table->string('transmission', 500)->nullable();                        // how it spreads to people
            $table->text('description')->nullable();
            $table->boolean('is_custom')->default(false);                           // added by the CHO in Zoonotic Diseases
            $table->unsignedBigInteger('created_by')->nullable();                   // CHO user who added a custom disease
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('diseases');
    }
};
