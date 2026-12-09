# API (draft 3)

Base URL: `/api`. Send `Accept: application/json` with every request.
Sign in with `POST /api/login`, then send `Authorization: Bearer <token>`.

Roles: `administrator` (CHO / CESU), `co_admin` (center owner), `nurse`,
`patient`. A wrong role or an inactive account gets 403. A Co-Admin or nurse
only reaches records of their own center (403 otherwise).

Common answers:

| Status | When |
|---|---|
| 200 / 201 | done / created |
| 202 | a Train or Predict job was put on the queue |
| 401 | no token or a bad token |
| 403 | wrong role, inactive account, or another center's record |
| 422 | the input is wrong: `{"message": "...", "errors": {"field": ["..."]}}` |
| 429 | too many requests (login: 5 per minute; API: 120 per minute) |

Lists are paginated (50 per page, `?page=2`) unless said otherwise.
Responses that hold a prediction, an assessment or a symptom match carry a
`disclaimer` field that the page must show.

---

## Sign-in (anyone)

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/health` | | `{ok, app: "zoonotic", time, demo_accounts}`. No sign-in. The web app calls it first to know the server is there. |
| POST | `/login` | `login` (username or email), `password`, `device_name`? | `token`, `user` (id, role, name, center, patient_id ...) |
| POST | `/logout` | | revokes the token |
| GET | `/me` | | the signed-in user |

## Lists for forms (any signed-in user)

| Path | Query | Notes |
|---|---|---|
| `/reference/barangays` | | 26 barangays with centroid |
| `/reference/puroks` | `barangay_id` | |
| `/reference/diseases` | | active diseases |
| `/reference/exposure-types` | | bite, scratch, lick ... with base category |
| `/reference/body-regions` | | wound sites with zone (head, hand, face, genital ...) |
| `/reference/animals` | `disease_id`? | |
| `/reference/medical-conditions` | | `is_immunocompromising` marks the IM regimen |
| `/reference/symptoms` | `locale` = en, fil, ceb | |
| `/reference/rabies-regimens` | | pep_id, pep_im, booster with day offsets |
| `/reference/disease-vaccines` | `disease_id` | |
| `/reference/disease-fields` | `disease_id` | extra form fields of a custom disease |
| `/reference/centers` | | accredited centers with opening hours |

## All staff (administrator, co_admin, nurse)

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/risk-map/predictive` | `disease` (code, e.g. ANIMAL_BITE) | `target_month`, `colors`, `barangays[]` with prob_low, prob_moderate, prob_high, risk_level, is_alert, trend, `top_reasons[]` (3 SHAP factors), `shap[]` (every input: feature_key, feature_value, shap_value, rank_order), `model` (the run's model: features, test results, global SHAP, `data_from`, `data_to`; null before the first published run), `disclaimer` |
| GET | `/risk-map/descriptive` | `disease`, `year`? | `years`, `colors`, `barangays[]` with total_cases (from `v_yearly_cases`) |
| GET | `/risk-map/trend` | `disease` | `[{month, cases}]` city-wide, from published uploads |
| POST | `/symptom-checker` | `symptoms[]` (codes), `locale`? | `results[]` ranked: match (A1), coverage, explained, matched, severity (M9), `disclaimer` |
| GET | `/my-alerts` | | alerts sent to me (with `prediction_id`) |
| POST | `/my-alerts/{alert}/read` | | marks it read |

## CHO / CESU (`/admin`, administrator only)

**Centers and accounts**

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/admin/centers` | `status`?, `q`? | |
| POST | `/admin/centers` | name, center_type, ownership, barangay_id, latitude, longitude, owner_name, owner_mobile, is_bite_center, has_rig, `hours[]` ... | starts as `pending` |
| GET / PUT | `/admin/centers/{center}` | same fields | |
| POST | `/admin/centers/{center}/accreditation` | `accreditation_status` (pending, accredited, expired, deactivated), `doh_accreditation_no`, `accreditation_valid_until` | deactivating also deactivates the center's accounts |
| POST | `/admin/centers/{center}/co-admin` | first_name, last_name, sex, birthdate (18+), email, username? ... | only for an accredited center; returns `temporary_password` once |
| GET | `/admin/users` | `role`?, `center_id`? | |
| POST | `/admin/users/{user}/active` | `is_active` | |

**Zoonotic Diseases module**

| Method | Path | Body | Notes |
|---|---|---|---|
| GET / POST | `/admin/diseases` | name, pathogen_type, map_color_hex, in_study, causative_agent, transmission, description | a new disease is custom and not predicted |
| GET / PUT | `/admin/diseases/{disease}` | same + is_active, is_predicted | |
| PUT | `/admin/diseases/{disease}/symptoms` | `symptoms[]`: {code or label, is_key_sign, is_red_flag, severity, severity_basis} | replaces the list; key sign weight 2 |
| PUT | `/admin/diseases/{disease}/animals` | `animal_ids[]` | |
| POST / PUT | `/admin/diseases/{disease}/fields[/{field}]` | label, field_type (text, textarea, number, date, yes_no, choice, multi_choice), options[], is_required | extra fields on the case form |
| POST / PUT | `/admin/diseases/{disease}/vaccines[/{vaccine}]` | name, kind, route_dose, schedule_days ("0, 3, 7") | returns `parsed_days` |
| PUT | `/admin/rabies-regimens/{code}` | `day_offsets` ("0, 3, 7, 28", must start at 0), label, basis | M3 uses this |

**Data uploads (monthly counts CSV)**

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/admin/uploads/template` | | the CSV template |
| GET | `/admin/uploads` | | |
| POST | `/admin/uploads` | `file` (CSV, max 10 MB), `source_office`?, `notes`? | checks the file at once; status `validated` or `needs_review`; a file uploaded before is refused |
| GET | `/admin/uploads/{upload}` | `severity`?, `page`? | `upload` + `issues` (100 per page: row, column, message, suggested_value) + `counts` (error, warning, fixable) |
| GET | `/admin/stored-data` | | per disease code: `from`, `to` (YYYY-MM), `rows`, `years` {year: cases} of the uploaded monthly counts |
| POST | `/admin/uploads/{upload}/apply-suggestions` | | uses every suggested barangay name and checks again |
| POST | `/admin/uploads/{upload}/publish` | | writes the valid rows to `case_counts`; returns rows_added, rows_replaced, rows_skipped |
| POST | `/admin/uploads/{upload}/reject` | `reason` | |

CSV columns: `barangay, year, month, disease, cases`, and `cat3_cases` for
animal bites (see the template). Other common header names also work, e.g.
"Brgy", "Total cases", "ICD10". Columns with personal data (name, address,
phone ...) are never read, and the upload is marked `pii_removed`.

**Models and predictions**

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/admin/models` | `disease`? | |
| POST | `/admin/models/train` | `disease` (code), `activate`?, `notes`?, `params`? {n_estimators 10-400, max_depth 1-6, learning_rate, reg_lambda, gamma, min_child_weight, test_months 3-12, alert_threshold 0-1} | 202; the model appears as `candidate` (or `active`). Settings left out use ml/zoonotic_ml/settings.py. With QUEUE_CONNECTION=sync the answer comes after training, and a Python error is a 422. |
| GET | `/admin/models/{model}` | | features, evaluation (accuracy, precision, recall, F1, AUC, confusion matrix; `per_class_metrics` also has each class's AUC and training rows, and for `high` the ROC points and the alert threshold table), `global_shap[]`, `trained_by_name`, `data_from`/`data_to`, training uploads |
| POST | `/admin/models/{model}/activate` | | archives the disease's previous active model |
| POST | `/admin/models/{model}/archive` | | |
| GET | `/admin/prediction-runs` | | |
| POST | `/admin/prediction-runs` | `disease`, `ml_model_id`?, `publish`? | 202, or 422 when the disease has no active model |
| GET | `/admin/prediction-runs/{run}` | | `predictions[]` with all SHAP values |
| POST | `/admin/prediction-runs/{run}/publish` / `unpublish` | | only a published run shows on the risk map |

**Alerts, reports, cases, audit**

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/admin/alerts` | `status`? | raised by a prediction when P(High) >= threshold |
| POST | `/admin/alerts/{alert}/send` | `user_ids[]`?, `channel`? | without user_ids, goes to the matching alert designations |
| POST | `/admin/alerts/{alert}/review` | `status` (acknowledged, actioned, dismissed), `action_notes` | |
| GET / POST | `/admin/alert-designations` | user_id, disease_id?, barangay_id?, channel | who receives which alerts |
| DELETE | `/admin/alert-designations/{id}` | | |
| GET | `/admin/center-reports[/{report}]` | | monthly reports of the centers |
| POST | `/admin/center-reports/{report}/review` | `decision` (approved, returned), `return_reason` | approved counts are used by the model for months without CESU data |
| GET | `/admin/cases[/{case}]` | `status`?, `disease`? | every center; the patient is shown as code, age, sex and barangay only |
| GET | `/admin/audit-logs` | `user_id`?, `action`?, `type`?, `from`?, `to`? | |

## Co-Admin only

| Method | Path | Body | Notes |
|---|---|---|---|
| GET / POST | `/center/nurses` | first_name, last_name, sex, birthdate (18+), email, `prc_license_no` (required) ... | POST returns `temporary_password` once |
| PUT | `/center/nurses/{nurse}` | same fields | |
| POST | `/center/nurses/{nurse}/active` | `is_active` | |
| POST | `/transfers/{transfer}/accept` | | the patient and the scheduled doses move to this center |
| POST | `/transfers/{transfer}/decline` | `decline_reason` | |

## Co-Admin or CHO / CESU

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/cases/{case}/verify` | `case_classification`?, `outcome`? | only a submitted case |
| POST | `/cases/{case}/return` | `return_reason` | back to the nurse |

## Center staff (Co-Admin and nurse)

**Web app (draft 3)**

| Method | Path | Notes |
|---|---|---|
| GET | `/center/workspace` | one answer for the center screens: `center`, `patients` (with guardians, `medical_condition_ids`), `cases` (with their disease details, `exposure_types`, `wound_sites`), `doses` (with `reminded`), `staff` names, `lookups` (barangays, puroks, animals, medical_conditions) and the server's `today`. Own center only |

**Patients**

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/patients` | `q`? (name or code) | own center only |
| POST | `/patients` | first_name, last_name, sex, birthdate, barangay_id, purok_id?, weight_kg, temperature_c, mobile_number?, medical_condition_ids[]?, `guardian` {full_name, relationship, sex, mobile_number} | guardian required under 18 (M6); returns age, needs_guardian, has_fever (M7) |
| GET / PUT | `/patients/{patient}` | same fields | |
| POST | `/patients/{patient}/portal-account` | `username` | returns `temporary_password` once |
| GET / POST | `/transfers` | patient_id, to_center_id, reason | to another accredited center |
| POST | `/transfers/{transfer}/cancel` | | |

**Cases**

Every case form takes: `patient_id`, `consultation_date`, `onset_date`?,
`next_visit_date`?, `outcome`?, `submit`? (true sends it to the Co-Admin at once).

| Method | Path | Extra body | Notes |
|---|---|---|---|
| POST | `/rabies/assess` | `exposure_types[]`, skin_broken, bled_spontaneously, wound_sites[], multiple_wounds, animal_id, prior_vaccination, patient_id? ... | preview only, saves nothing: category (M1, M2), regimen, RIG dose (M4), antibiotics (M5), notes |
| POST | `/cases/rabies` | the assess fields + incident_date, regimen, vaccine_name (PVRV, PCECV), vaccine_route, rig_type, erig_skin_test, day0_date, day0_given, override_category + override_reason ... | saves the case and creates the dose schedule (M3); RIG is refused when not indicated, ERIG with a positive skin test |
| POST | `/cases/leptospirosis` | fever, common_findings[], serious_findings[], flood_exposure, animal_contact, occupation_risk, lab_test, lab_result ... | classification by M10 |
| POST | `/cases/salmonellosis` | fever, fever_days, symptoms[], water_source, lab_test, lab_result ... | classification by M11 |
| POST | `/cases/custom/{disease}` | `answers` {field_id: value}, case_classification? | required fields are checked; doses from the disease's vaccine schedule |
| GET | `/cases[/{case}]` | `status`?, `disease`? | own center |
| POST | `/cases/{case}/submit` | | draft or returned → submitted |

**Vaccinations**

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/vaccinations` | `view` = today, week, missed, upcoming | |
| POST | `/vaccinations/{dose}/given` | given_date?, route?, vaccine_brand?, lot_number?, with_rig? | RIG only up to Day 7; cancels the dose's pending SMS |
| POST | `/vaccinations/{dose}/missed` | remarks? | |
| POST | `/vaccinations/{dose}/reschedule` | scheduled_date, remarks? | |
| POST | `/vaccinations/{dose}/remind` | | queues an SMS now (guardian's number for a minor) |
| POST | `/vaccinations/{dose}/undo` | | draft 3: a dose marked given today goes back to scheduled |

**Monthly center reports**

| Method | Path | Body | Notes |
|---|---|---|---|
| GET / POST | `/center/reports` | `report_month` (YYYY-MM), `counts[]` {disease_id, barangay_id, case_count, cat3_count?, death_count?}, notes? | one row per disease and barangay |
| GET | `/center/reports/{report}` | | |
| POST | `/center/reports/{report}/submit` | | goes to CHO / CESU for review |

## Patient portal (patient only)

| Method | Path | Returns |
|---|---|---|
| GET | `/portal/schedule` | `upcoming` doses, `history` (given, missed), `check_ups` (next visit dates) |
