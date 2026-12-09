<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// All foreign keys of schema v4, added after every table exists because some
// tables point at each other (users <-> centers <-> patients).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('puroks', function (Blueprint $table) {
            $table->foreign('added_by', 'fk_purok_user')->references('id')->on('users')->nullOnDelete();
            $table->foreign('barangay_id', 'fk_purok_barangay')->references('id')->on('barangays')->cascadeOnDelete();
        });
        Schema::table('disease_icd_codes', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_icd_disease')->references('id')->on('diseases');
        });
        Schema::table('centers', function (Blueprint $table) {
            $table->foreign('barangay_id', 'fk_center_barangay')->references('id')->on('barangays');
            $table->foreign('purok_id', 'fk_center_purok')->references('id')->on('puroks')->nullOnDelete();
            $table->foreign('owner_user_id', 'fk_center_owner')->references('id')->on('users')->nullOnDelete();
            $table->foreign('accredited_by', 'fk_center_accr_by')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('users', function (Blueprint $table) {
            $table->foreign('role_id', 'fk_user_role')->references('id')->on('roles');
            $table->foreign('center_id', 'fk_user_center')->references('id')->on('centers')->nullOnDelete();
            $table->foreign('barangay_id', 'fk_user_barangay')->references('id')->on('barangays')->nullOnDelete();
            $table->foreign('purok_id', 'fk_user_purok')->references('id')->on('puroks')->nullOnDelete();
            $table->foreign('patient_id', 'fk_user_patient')->references('id')->on('patients')->nullOnDelete();
        });
        Schema::table('center_operating_hours', function (Blueprint $table) {
            $table->foreign('center_id', 'fk_hours_center')->references('id')->on('centers')->cascadeOnDelete();
        });
        Schema::table('data_uploads', function (Blueprint $table) {
            $table->foreign('uploaded_by', 'fk_upload_user')->references('id')->on('users');
            $table->foreign('import_template_id', 'fk_upload_template')->references('id')->on('import_templates')->nullOnDelete();
            $table->foreign('disease_id', 'fk_upload_disease')->references('id')->on('diseases');
        });
        Schema::table('upload_validation_issues', function (Blueprint $table) {
            $table->foreign('data_upload_id', 'fk_issue_upload')->references('id')->on('data_uploads')->cascadeOnDelete();
            $table->foreign('resolved_by', 'fk_issue_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('center_reports', function (Blueprint $table) {
            $table->foreign('center_id', 'fk_fr_center')->references('id')->on('centers');
            $table->foreign('submitted_by', 'fk_fr_submitter')->references('id')->on('users');
            $table->foreign('reviewed_by', 'fk_fr_reviewer')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('case_counts', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_cc_disease')->references('id')->on('diseases');
            $table->foreign('barangay_id', 'fk_cc_barangay')->references('id')->on('barangays');
            $table->foreign('data_upload_id', 'fk_cc_upload')->references('id')->on('data_uploads')->nullOnDelete();
            // No ON DELETE CASCADE: MySQL 8 refuses it on the base column of the stored column report_key
            $table->foreign('center_report_id', 'fk_cc_report')->references('id')->on('center_reports');
        });
        Schema::table('case_reports', function (Blueprint $table) {
            $table->foreign('patient_id', 'fk_cr_patient')->references('id')->on('patients')->nullOnDelete();
            $table->foreign('disease_id', 'fk_cr_disease')->references('id')->on('diseases');
            $table->foreign('center_id', 'fk_cr_center')->references('id')->on('centers');
            $table->foreign('barangay_id', 'fk_cr_barangay')->references('id')->on('barangays');
            $table->foreign('reported_by', 'fk_cr_reporter')->references('id')->on('users');
            $table->foreign('verified_by', 'fk_cr_verifier')->references('id')->on('users')->nullOnDelete();
            $table->foreign('data_upload_id', 'fk_cr_upload')->references('id')->on('data_uploads')->nullOnDelete();
        });
        Schema::table('animal_bite_details', function (Blueprint $table) {
            $table->foreign('case_report_id', 'fk_abd_case')->references('id')->on('case_reports')->cascadeOnDelete();
            $table->foreign('incident_barangay_id', 'fk_abd_barangay')->references('id')->on('barangays')->nullOnDelete();
            $table->foreign('incident_purok_id', 'fk_abd_purok')->references('id')->on('puroks')->nullOnDelete();
            $table->foreign('animal_id', 'fk_abd_animal')->references('id')->on('animals')->nullOnDelete();
            $table->foreign('category_confirmed_by', 'fk_abd_confirm')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('animal_bite_exposures', function (Blueprint $table) {
            $table->foreign('case_report_id', 'fk_abe_case')->references('case_report_id')->on('animal_bite_details')->cascadeOnDelete();
            $table->foreign('exposure_type_id', 'fk_abe_type')->references('id')->on('exposure_types');
        });
        Schema::table('animal_bite_wound_sites', function (Blueprint $table) {
            $table->foreign('case_report_id', 'fk_abw_case')->references('case_report_id')->on('animal_bite_details')->cascadeOnDelete();
            $table->foreign('body_region_id', 'fk_abw_region')->references('id')->on('body_regions');
        });
        Schema::table('patient_medical_conditions', function (Blueprint $table) {
            $table->foreign('patient_id', 'fk_pmc_patient')->references('id')->on('patients')->cascadeOnDelete();
            $table->foreign('medical_condition_id', 'fk_pmc_condition')->references('id')->on('medical_conditions');
        });
        Schema::table('vaccination_schedules', function (Blueprint $table) {
            $table->foreign('case_report_id', 'fk_vs_case')->references('id')->on('case_reports')->cascadeOnDelete();
            $table->foreign('patient_id', 'fk_vs_patient')->references('id')->on('patients')->cascadeOnDelete();
            $table->foreign('center_id', 'fk_vs_center')->references('id')->on('centers');
            $table->foreign('given_by', 'fk_vs_nurse')->references('id')->on('users')->nullOnDelete();
            $table->foreign('disease_vaccine_id', 'fk_vs_vaccine')->references('id')->on('disease_vaccines')->nullOnDelete();
        });
        Schema::table('leptospirosis_details', function (Blueprint $table) {
            $table->foreign('case_report_id', 'fk_lep_case')->references('id')->on('case_reports')->cascadeOnDelete();
            $table->foreign('exposure_barangay_id', 'fk_lep_brgy')->references('id')->on('barangays')->nullOnDelete();
            $table->foreign('exposure_purok_id', 'fk_lep_purok')->references('id')->on('puroks')->nullOnDelete();
        });
        Schema::table('salmonellosis_details', function (Blueprint $table) {
            $table->foreign('case_report_id', 'fk_sal_case')->references('id')->on('case_reports')->cascadeOnDelete();
        });
        Schema::table('ml_models', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_model_disease')->references('id')->on('diseases');
            $table->foreign('trained_by', 'fk_model_trainer')->references('id')->on('users')->nullOnDelete();
            $table->foreign('activated_by', 'fk_model_activator')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('ml_model_training_data', function (Blueprint $table) {
            $table->foreign('ml_model_id', 'fk_mtd_model')->references('id')->on('ml_models')->cascadeOnDelete();
            $table->foreign('data_upload_id', 'fk_mtd_upload')->references('id')->on('data_uploads');
        });
        Schema::table('ml_model_features', function (Blueprint $table) {
            $table->foreign('ml_model_id', 'fk_mf_model')->references('id')->on('ml_models')->cascadeOnDelete();
        });
        Schema::table('ml_model_evaluations', function (Blueprint $table) {
            $table->foreign('ml_model_id', 'fk_eval_model')->references('id')->on('ml_models')->cascadeOnDelete();
        });
        Schema::table('shap_global_importances', function (Blueprint $table) {
            $table->foreign('ml_model_id', 'fk_sg_model')->references('id')->on('ml_models')->cascadeOnDelete();
            $table->foreign('ml_model_feature_id', 'fk_sg_feature')->references('id')->on('ml_model_features')->cascadeOnDelete();
        });
        Schema::table('prediction_runs', function (Blueprint $table) {
            $table->foreign('ml_model_id', 'fk_pr_model')->references('id')->on('ml_models');
            $table->foreign('run_by', 'fk_pr_runner')->references('id')->on('users')->nullOnDelete();
            $table->foreign('reviewed_by', 'fk_pr_reviewer')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('predictions', function (Blueprint $table) {
            $table->foreign('prediction_run_id', 'fk_pred_run')->references('id')->on('prediction_runs')->cascadeOnDelete();
            $table->foreign('barangay_id', 'fk_pred_barangay')->references('id')->on('barangays');
        });
        Schema::table('shap_local_values', function (Blueprint $table) {
            $table->foreign('prediction_id', 'fk_sl_pred')->references('id')->on('predictions')->cascadeOnDelete();
            $table->foreign('ml_model_feature_id', 'fk_sl_feature')->references('id')->on('ml_model_features');
        });
        Schema::table('risk_thresholds', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_rt_disease')->references('id')->on('diseases');
            $table->foreign('updated_by', 'fk_rt_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('alert_designations', function (Blueprint $table) {
            $table->foreign('user_id', 'fk_ad_user')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('disease_id', 'fk_ad_disease')->references('id')->on('diseases')->cascadeOnDelete();
            $table->foreign('barangay_id', 'fk_ad_barangay')->references('id')->on('barangays')->cascadeOnDelete();
        });
        Schema::table('alerts', function (Blueprint $table) {
            $table->foreign('prediction_id', 'fk_alert_pred')->references('id')->on('predictions')->cascadeOnDelete();
            $table->foreign('reviewed_by', 'fk_alert_user')->references('id')->on('users')->nullOnDelete();
            $table->foreign('sent_by', 'fk_alert_sender')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('alert_recipients', function (Blueprint $table) {
            $table->foreign('alert_id', 'fk_ar_alert')->references('id')->on('alerts')->cascadeOnDelete();
            $table->foreign('user_id', 'fk_ar_user')->references('id')->on('users')->cascadeOnDelete();
        });
        Schema::table('generated_reports', function (Blueprint $table) {
            $table->foreign('generated_by', 'fk_rep_user')->references('id')->on('users');
        });
        Schema::table('symptom_translations', function (Blueprint $table) {
            $table->foreign('symptom_id', 'fk_st_symptom')->references('id')->on('symptoms')->cascadeOnDelete();
        });
        Schema::table('disease_symptoms', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_ds_disease')->references('id')->on('diseases')->cascadeOnDelete();
            $table->foreign('symptom_id', 'fk_ds_symptom')->references('id')->on('symptoms')->cascadeOnDelete();
        });
        Schema::table('animals', function (Blueprint $table) {
            $table->foreign('created_by', 'fk_animal_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('disease_animals', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_da_disease')->references('id')->on('diseases')->cascadeOnDelete();
            $table->foreign('animal_id', 'fk_da_animal')->references('id')->on('animals')->cascadeOnDelete();
            $table->foreign('placed_by', 'fk_da_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('disease_severity_rules', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_dsr_disease')->references('id')->on('diseases')->cascadeOnDelete();
            $table->foreign('updated_by', 'fk_dsr_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('disease_form_fields', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_dff_disease')->references('id')->on('diseases')->cascadeOnDelete();
            $table->foreign('created_by', 'fk_dff_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('case_field_values', function (Blueprint $table) {
            $table->foreign('case_report_id', 'fk_cfv_case')->references('id')->on('case_reports')->cascadeOnDelete();
            $table->foreign('field_id', 'fk_cfv_field')->references('id')->on('disease_form_fields')->cascadeOnDelete();
        });
        Schema::table('disease_vaccines', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_dv_disease')->references('id')->on('diseases')->cascadeOnDelete();
        });
        Schema::table('rabies_regimens', function (Blueprint $table) {
            $table->foreign('updated_by', 'fk_rr_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('health_contents', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_hc_disease')->references('id')->on('diseases')->cascadeOnDelete();
            $table->foreign('created_by', 'fk_hc_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('health_content_translations', function (Blueprint $table) {
            $table->foreign('health_content_id', 'fk_hct_content')->references('id')->on('health_contents')->cascadeOnDelete();
        });
        Schema::table('patients', function (Blueprint $table) {
            $table->foreign('registered_center_id', 'fk_pat_center')->references('id')->on('centers');
            $table->foreign('barangay_id', 'fk_pat_barangay')->references('id')->on('barangays');
            $table->foreign('purok_id', 'fk_pat_purok')->references('id')->on('puroks')->nullOnDelete();
            $table->foreign('registered_by', 'fk_pat_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('patient_guardians', function (Blueprint $table) {
            $table->foreign('patient_id', 'fk_pg_patient')->references('id')->on('patients')->cascadeOnDelete();
            $table->foreign('barangay_id', 'fk_pg_barangay')->references('id')->on('barangays')->nullOnDelete();
            $table->foreign('purok_id', 'fk_pg_purok')->references('id')->on('puroks')->nullOnDelete();
        });
        Schema::table('patient_transfers', function (Blueprint $table) {
            $table->foreign('patient_id', 'fk_pt_patient')->references('id')->on('patients')->cascadeOnDelete();
            $table->foreign('from_center_id', 'fk_pt_from')->references('id')->on('centers');
            $table->foreign('to_center_id', 'fk_pt_to')->references('id')->on('centers');
            $table->foreign('requested_by', 'fk_pt_req')->references('id')->on('users');
            $table->foreign('decided_by', 'fk_pt_dec')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('sms_reminders', function (Blueprint $table) {
            $table->foreign('patient_id', 'fk_sms_patient')->references('id')->on('patients')->cascadeOnDelete();
            $table->foreign('vaccination_schedule_id', 'fk_sms_dose')->references('id')->on('vaccination_schedules')->cascadeOnDelete();
            $table->foreign('case_report_id', 'fk_sms_case')->references('id')->on('case_reports')->cascadeOnDelete();
        });
        Schema::table('audit_logs', function (Blueprint $table) {
            $table->foreign('user_id', 'fk_audit_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('knowledge_documents', function (Blueprint $table) {
            $table->foreign('disease_id', 'fk_kd_disease')->references('id')->on('diseases')->nullOnDelete();
            $table->foreign('uploaded_by', 'fk_kd_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('knowledge_passages', function (Blueprint $table) {
            $table->foreign('knowledge_document_id', 'fk_kp_doc')->references('id')->on('knowledge_documents')->cascadeOnDelete();
        });
        Schema::table('health_questions', function (Blueprint $table) {
            $table->foreign('user_id', 'fk_hq_user')->references('id')->on('users')->nullOnDelete();
        });
        Schema::table('health_advisories', function (Blueprint $table) {
            $table->foreign('alert_id', 'fk_ha_alert')->references('id')->on('alerts')->nullOnDelete();
            $table->foreign('disease_id', 'fk_ha_disease')->references('id')->on('diseases');
            $table->foreign('barangay_id', 'fk_ha_barangay')->references('id')->on('barangays')->nullOnDelete();
            $table->foreign('approved_by', 'fk_ha_user')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('health_advisories', function (Blueprint $table) {
            $table->dropForeign('fk_ha_alert');
            $table->dropForeign('fk_ha_disease');
            $table->dropForeign('fk_ha_barangay');
            $table->dropForeign('fk_ha_user');
        });
        Schema::table('health_questions', function (Blueprint $table) {
            $table->dropForeign('fk_hq_user');
        });
        Schema::table('knowledge_passages', function (Blueprint $table) {
            $table->dropForeign('fk_kp_doc');
        });
        Schema::table('knowledge_documents', function (Blueprint $table) {
            $table->dropForeign('fk_kd_disease');
            $table->dropForeign('fk_kd_user');
        });
        Schema::table('audit_logs', function (Blueprint $table) {
            $table->dropForeign('fk_audit_user');
        });
        Schema::table('sms_reminders', function (Blueprint $table) {
            $table->dropForeign('fk_sms_patient');
            $table->dropForeign('fk_sms_dose');
            $table->dropForeign('fk_sms_case');
        });
        Schema::table('patient_transfers', function (Blueprint $table) {
            $table->dropForeign('fk_pt_patient');
            $table->dropForeign('fk_pt_from');
            $table->dropForeign('fk_pt_to');
            $table->dropForeign('fk_pt_req');
            $table->dropForeign('fk_pt_dec');
        });
        Schema::table('patient_guardians', function (Blueprint $table) {
            $table->dropForeign('fk_pg_patient');
            $table->dropForeign('fk_pg_barangay');
            $table->dropForeign('fk_pg_purok');
        });
        Schema::table('patients', function (Blueprint $table) {
            $table->dropForeign('fk_pat_center');
            $table->dropForeign('fk_pat_barangay');
            $table->dropForeign('fk_pat_purok');
            $table->dropForeign('fk_pat_user');
        });
        Schema::table('health_content_translations', function (Blueprint $table) {
            $table->dropForeign('fk_hct_content');
        });
        Schema::table('health_contents', function (Blueprint $table) {
            $table->dropForeign('fk_hc_disease');
            $table->dropForeign('fk_hc_user');
        });
        Schema::table('rabies_regimens', function (Blueprint $table) {
            $table->dropForeign('fk_rr_user');
        });
        Schema::table('disease_vaccines', function (Blueprint $table) {
            $table->dropForeign('fk_dv_disease');
        });
        Schema::table('case_field_values', function (Blueprint $table) {
            $table->dropForeign('fk_cfv_case');
            $table->dropForeign('fk_cfv_field');
        });
        Schema::table('disease_form_fields', function (Blueprint $table) {
            $table->dropForeign('fk_dff_disease');
            $table->dropForeign('fk_dff_user');
        });
        Schema::table('disease_severity_rules', function (Blueprint $table) {
            $table->dropForeign('fk_dsr_disease');
            $table->dropForeign('fk_dsr_user');
        });
        Schema::table('disease_animals', function (Blueprint $table) {
            $table->dropForeign('fk_da_disease');
            $table->dropForeign('fk_da_animal');
            $table->dropForeign('fk_da_user');
        });
        Schema::table('animals', function (Blueprint $table) {
            $table->dropForeign('fk_animal_user');
        });
        Schema::table('disease_symptoms', function (Blueprint $table) {
            $table->dropForeign('fk_ds_disease');
            $table->dropForeign('fk_ds_symptom');
        });
        Schema::table('symptom_translations', function (Blueprint $table) {
            $table->dropForeign('fk_st_symptom');
        });
        Schema::table('generated_reports', function (Blueprint $table) {
            $table->dropForeign('fk_rep_user');
        });
        Schema::table('alert_recipients', function (Blueprint $table) {
            $table->dropForeign('fk_ar_alert');
            $table->dropForeign('fk_ar_user');
        });
        Schema::table('alerts', function (Blueprint $table) {
            $table->dropForeign('fk_alert_pred');
            $table->dropForeign('fk_alert_user');
            $table->dropForeign('fk_alert_sender');
        });
        Schema::table('alert_designations', function (Blueprint $table) {
            $table->dropForeign('fk_ad_user');
            $table->dropForeign('fk_ad_disease');
            $table->dropForeign('fk_ad_barangay');
        });
        Schema::table('risk_thresholds', function (Blueprint $table) {
            $table->dropForeign('fk_rt_disease');
            $table->dropForeign('fk_rt_user');
        });
        Schema::table('shap_local_values', function (Blueprint $table) {
            $table->dropForeign('fk_sl_pred');
            $table->dropForeign('fk_sl_feature');
        });
        Schema::table('predictions', function (Blueprint $table) {
            $table->dropForeign('fk_pred_run');
            $table->dropForeign('fk_pred_barangay');
        });
        Schema::table('prediction_runs', function (Blueprint $table) {
            $table->dropForeign('fk_pr_model');
            $table->dropForeign('fk_pr_runner');
            $table->dropForeign('fk_pr_reviewer');
        });
        Schema::table('shap_global_importances', function (Blueprint $table) {
            $table->dropForeign('fk_sg_model');
            $table->dropForeign('fk_sg_feature');
        });
        Schema::table('ml_model_evaluations', function (Blueprint $table) {
            $table->dropForeign('fk_eval_model');
        });
        Schema::table('ml_model_features', function (Blueprint $table) {
            $table->dropForeign('fk_mf_model');
        });
        Schema::table('ml_model_training_data', function (Blueprint $table) {
            $table->dropForeign('fk_mtd_model');
            $table->dropForeign('fk_mtd_upload');
        });
        Schema::table('ml_models', function (Blueprint $table) {
            $table->dropForeign('fk_model_disease');
            $table->dropForeign('fk_model_trainer');
            $table->dropForeign('fk_model_activator');
        });
        Schema::table('salmonellosis_details', function (Blueprint $table) {
            $table->dropForeign('fk_sal_case');
        });
        Schema::table('leptospirosis_details', function (Blueprint $table) {
            $table->dropForeign('fk_lep_case');
            $table->dropForeign('fk_lep_brgy');
            $table->dropForeign('fk_lep_purok');
        });
        Schema::table('vaccination_schedules', function (Blueprint $table) {
            $table->dropForeign('fk_vs_case');
            $table->dropForeign('fk_vs_patient');
            $table->dropForeign('fk_vs_center');
            $table->dropForeign('fk_vs_nurse');
            $table->dropForeign('fk_vs_vaccine');
        });
        Schema::table('patient_medical_conditions', function (Blueprint $table) {
            $table->dropForeign('fk_pmc_patient');
            $table->dropForeign('fk_pmc_condition');
        });
        Schema::table('animal_bite_wound_sites', function (Blueprint $table) {
            $table->dropForeign('fk_abw_case');
            $table->dropForeign('fk_abw_region');
        });
        Schema::table('animal_bite_exposures', function (Blueprint $table) {
            $table->dropForeign('fk_abe_case');
            $table->dropForeign('fk_abe_type');
        });
        Schema::table('animal_bite_details', function (Blueprint $table) {
            $table->dropForeign('fk_abd_case');
            $table->dropForeign('fk_abd_barangay');
            $table->dropForeign('fk_abd_purok');
            $table->dropForeign('fk_abd_animal');
            $table->dropForeign('fk_abd_confirm');
        });
        Schema::table('case_reports', function (Blueprint $table) {
            $table->dropForeign('fk_cr_patient');
            $table->dropForeign('fk_cr_disease');
            $table->dropForeign('fk_cr_center');
            $table->dropForeign('fk_cr_barangay');
            $table->dropForeign('fk_cr_reporter');
            $table->dropForeign('fk_cr_verifier');
            $table->dropForeign('fk_cr_upload');
        });
        Schema::table('case_counts', function (Blueprint $table) {
            $table->dropForeign('fk_cc_disease');
            $table->dropForeign('fk_cc_barangay');
            $table->dropForeign('fk_cc_upload');
            $table->dropForeign('fk_cc_report');
        });
        Schema::table('center_reports', function (Blueprint $table) {
            $table->dropForeign('fk_fr_center');
            $table->dropForeign('fk_fr_submitter');
            $table->dropForeign('fk_fr_reviewer');
        });
        Schema::table('upload_validation_issues', function (Blueprint $table) {
            $table->dropForeign('fk_issue_upload');
            $table->dropForeign('fk_issue_user');
        });
        Schema::table('data_uploads', function (Blueprint $table) {
            $table->dropForeign('fk_upload_user');
            $table->dropForeign('fk_upload_template');
            $table->dropForeign('fk_upload_disease');
        });
        Schema::table('center_operating_hours', function (Blueprint $table) {
            $table->dropForeign('fk_hours_center');
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropForeign('fk_user_role');
            $table->dropForeign('fk_user_center');
            $table->dropForeign('fk_user_barangay');
            $table->dropForeign('fk_user_purok');
            $table->dropForeign('fk_user_patient');
        });
        Schema::table('centers', function (Blueprint $table) {
            $table->dropForeign('fk_center_barangay');
            $table->dropForeign('fk_center_purok');
            $table->dropForeign('fk_center_owner');
            $table->dropForeign('fk_center_accr_by');
        });
        Schema::table('disease_icd_codes', function (Blueprint $table) {
            $table->dropForeign('fk_icd_disease');
        });
        Schema::table('puroks', function (Blueprint $table) {
            $table->dropForeign('fk_purok_user');
            $table->dropForeign('fk_purok_barangay');
        });
    }
};
