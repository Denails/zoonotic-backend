# Zoonotic Risk GenSan: backend (draft 3)

The backend of the Explainable ML System for Zoonotic Disease Risk Prediction
and Management in General Santos City. It is a JSON API, and since draft 2 it
also serves the web app (the v4.1 prototype, in `public/`), which talks to the
API on the same server. How to run it and put it online: **[../DEPLOY.md](../DEPLOY.md)**.

Connected to the API so far: sign-in, Data Upload, Model Training, Risk Map &
XAI, early warnings (`public/js/live.js`), and since draft 3 the center
screens: Patients, New case (rabies, leptospirosis, salmonellosis), Cases and
verification, Vaccinations and the nurse dashboard counts
(`public/js/live-staff.js`, reading `GET /api/center/workspace`). The other
screens still use the sample data saved in the browser, with a note at the
top. Opened as a plain file without the server, the web app still works on
sample data only.

```
backend/
  web/   Laravel 12 API (PHP 8.2+), MySQL 8 or MariaDB, Sanctum tokens
  ml/    Python package zoonotic_ml (XGBoost + SHAP), started by Laravel as a queued job
```

How the parts work together:

1. CHO / CESU uploads a monthly counts CSV. Laravel checks it, suggests fixes,
   and on Publish writes the rows to `case_counts`.
2. CHO / CESU clicks Train. Laravel puts a `TrainModelJob` on the queue. The
   queue worker runs `python -m zoonotic_ml train`, which reads `case_counts`
   and writes `ml_models`, `ml_model_features`, `ml_model_evaluations`,
   `shap_global_importances` and `ml_model_training_data`.
3. CHO / CESU activates the model and runs a prediction (`RunPredictionJob`).
   Python writes `prediction_runs`, `predictions`, `shap_local_values` and
   `alerts` (when P(High) >= the model's alert threshold, 0.5).
4. The risk map and dashboards only read MySQL (`v_latest_predictions`,
   `v_yearly_cases`). Python never runs on a page load.

The tables are the 59 tables and 2 views of schema v4.2, with the same names.
The migrations were checked against `zoonotic_schema_v4.2.sql` with an
information_schema comparison on MySQL 8.0 and on MariaDB 10.11: tables,
columns, types, defaults, indexes, foreign keys, CHECK constraints and views
are identical. (v4.2 only removes one ON DELETE CASCADE that MySQL 8 refuses;
see section 10.)

---

## 1. What you need

| | Windows (development) | Ubuntu 24.04 (server) |
|---|---|---|
| PHP | XAMPP 8.2 (PHP 8.2.12) | `php8.3` from apt |
| Database | MySQL 8.0 Community Server (recommended), or XAMPP's MariaDB | MySQL 8.0 |
| Composer | getcomposer.org installer | `composer` from apt or getcomposer.org |
| Python | python.org 3.10 to 3.12 | `python3`, `python3-venv` |

PHP extensions: pdo_mysql, mbstring, openssl, fileinfo, zip, curl, bcmath.
In XAMPP open `php\php.ini` inside the XAMPP folder (for example `D:\xampp\php\php.ini`) and remove the `;` in front of
`extension=fileinfo` and `extension=zip` if it is there, then restart Apache.

## 2. Setup on Windows (XAMPP PHP + MySQL 8.0)

This uses PHP from XAMPP and MySQL 8.0 Community Server (installed with the
MySQL Installer, Windows service `MySQL80`). Do not start MySQL in the XAMPP
Control Panel: XAMPP's MariaDB and MySQL 8.0 both use port 3306.

1. Make sure the MySQL80 service is running (Windows Services, or
   `net start MySQL80` in an administrator terminal).
2. Create three empty databases (the last two are only for the tests).
   Do not import the SQL file: the migrations create the tables.

```
mysql -u root -p
CREATE DATABASE zoonotic_gensan  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE zoonotic_test    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE zoonotic_test_ml CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
exit
```

3. In a terminal (PowerShell or Command Prompt) inside `backend\web`:

```
composer install
copy .env.example .env
php artisan key:generate
```

4. In `.env` keep `DB_CONNECTION=mysql` and set `DB_PASSWORD` to the MySQL
   root password. (Using XAMPP's MariaDB instead: start MySQL in the XAMPP
   panel, create the databases in phpMyAdmin, and set `DB_CONNECTION=mariadb`.)
5. Create the tables, the reference data and the demo data:

```
php artisan migrate --seed
```

   If the database already has tables that Laravel did not make (for
   example from importing the SQL file in phpMyAdmin), you get "Table
   'barangays' already exists". Clear the database first, then run it again:

```
php artisan db:wipe --drop-views
php artisan migrate --seed
```

6. Start the server and open http://127.0.0.1:8000 (the web app and the API):

```
php artisan serve                  (http://127.0.0.1:8000)
php artisan schedule:work          (missed doses and SMS reminders, optional, own terminal)
```

With `QUEUE_CONNECTION=sync` (the default since draft 2) Train and Predict
run while the page waits. With `QUEUE_CONNECTION=database` they run in the
background, and `php artisan queue:work` must be running in its own terminal.

7. Set up Python for the ML part (section 5).

## 3. Setup on Ubuntu 24.04

The easy way (nginx, MySQL 8, PHP 8.3, Python, demo data, models, cron):
`sudo bash deploy/setup-ubuntu.sh` from the package folder. See
[../DEPLOY.md](../DEPLOY.md), Part C. By hand:

```
sudo apt install php8.3-cli php8.3-mysql php8.3-mbstring php8.3-xml php8.3-curl php8.3-zip php8.3-bcmath \
                 mysql-server composer python3-venv
sudo mysql -e "CREATE DATABASE zoonotic_gensan CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
               CREATE USER 'zoonotic'@'localhost' IDENTIFIED BY 'change-me';
               GRANT ALL ON zoonotic_gensan.* TO 'zoonotic'@'localhost';"
cd backend/web
composer install --no-dev --optimize-autoloader
cp .env.example .env && php artisan key:generate
# edit .env: APP_ENV=production, APP_DEBUG=false, DB_USERNAME, DB_PASSWORD,
#            ML_PYTHON=/full/path/backend/ml/.venv/bin/python
php artisan migrate --seed --force     # in production only the reference data is seeded
php artisan config:cache && php artisan route:cache
```

Serve `web/public` with nginx + php8.3-fpm. Keep the queue worker running
with systemd or supervisor (`php artisan queue:work --tries=1`), and add the
scheduler to cron:

```
* * * * * cd /path/to/backend/web && php artisan schedule:run >> /dev/null 2>&1
```

## 4. Demo accounts

`php artisan migrate --seed` (when `APP_ENV` is not production) creates these.
Every person and center in the demo data is made up. Password for all:
`Password123!`

| Username | Role | What it shows |
|---|---|---|
| cho.admin | administrator (CHO) | centers, uploads, models, predictions, alerts, audit log |
| cesu.staff | administrator (CESU) | same |
| centera.owner | co_admin | owner of Center A: nurses, transfers, verifying cases |
| centera.nurse | nurse | Center A: patients, cases, vaccinations |
| cho.nurse | nurse | City Health Office ABTC |
| patient.demo | patient | portal: own vaccination schedule |

The demo also publishes `database/seeders/data/sample_monthly_counts.csv`
(the v4 sample: 26 barangays, 2019-01 to 2026-06, 2262 rows), so you can
train a model right away.

Quick try with curl:

```
curl -X POST http://127.0.0.1:8000/api/login -H "Accept: application/json" \
     -d "login=cho.admin" -d "password=Password123!"
# copy the token, then:
curl http://127.0.0.1:8000/api/me -H "Accept: application/json" -H "Authorization: Bearer <token>"
```

All endpoints are in [docs/API.md](docs/API.md).

## 5. The ML part (Python)

```
cd backend\ml
python -m venv .venv
.venv\Scripts\activate                 (Ubuntu: source .venv/bin/activate)
pip install -r requirements.txt
```

Then point Laravel to that Python in `web\.env`:

```
ML_PYTHON=D:\Thesis\zoonotic-backend\ml\.venv\Scripts\python.exe   (Windows: the full path to your folder)
ML_PYTHON=/full/path/backend/ml/.venv/bin/python   (Ubuntu)
```

Train and predict from the command line (`--sync` runs it in the same
terminal):

```
php artisan ml:demo                                  (every disease with data: train, activate, publish the risk map)
php artisan ml:train ANIMAL_BITE --activate --sync
php artisan ml:predict ANIMAL_BITE --publish --sync
```

Only a published prediction run shows on the risk map. The web app's
**Use this model** button activates the model and publishes a new run.

Or through the API: `POST /api/admin/models/train`, then
`POST /api/admin/models/{id}/activate`, then `POST /api/admin/prediction-runs`.

With the sample data, ANIMAL_BITE v1 gives accuracy 0.622, macro F1 0.497 and
AUC (High) 0.778 on the last 6 months, the same numbers as the v4 prototype.
The prediction for 2026-07 covers 26 barangays and raises 3 alerts.

More in [../ml/README.md](../ml/README.md).

## 6. Scheduled commands

| Command | When | What |
|---|---|---|
| `doses:mark-missed` | daily 00:05 | M8: a scheduled dose whose date has passed becomes missed |
| `reminders:queue` | daily 06:00 | queues SMS for doses and check-ups due tomorrow (guardian's number for minors) |
| `reminders:send` | every 5 minutes | sends queued SMS. `SMS_DRIVER=log` writes them to `storage/logs` until a gateway is chosen |

## 7. Tests

```
php artisan test            (24 tests, needs the zoonotic_test database)
cd ..\ml && pytest          (3 tests, no database needed)
```

The ML end-to-end test uses `zoonotic_test_ml` and is skipped when
`ML_PYTHON` cannot import xgboost, shap and pymysql.

## 8. Where the code is

| Part | Files |
|---|---|
| Sign-in, roles | `app/Http/Controllers/Api/AuthController.php`, `app/Http/Middleware/EnsureRole.php`, `routes/api.php` |
| Audit log | `app/Services/AuditLogger.php`, `app/Models/Concerns/Auditable.php` (on the main models; personal fields are masked) |
| Medical rules | `app/Services/Medical/` |
| Patients, cases, schedules | `app/Services/Cases/`, `app/Http/Controllers/Api/Center/` |
| CSV upload | `app/Services/Data/MonthlyCountsValidator.php`, `app/Services/Data/UploadService.php` |
| ML jobs | `app/Jobs/`, `app/Services/Ml/MlRunner.php`, `config/ml.php`, `../ml/zoonotic_ml/` |
| Risk map | `app/Http/Controllers/Api/RiskMapController.php` |
| Reminders | `app/Services/Reminders/ReminderService.php`, `routes/console.php` |
| Tables | `database/migrations/` (one file per table, then foreign keys, then views) |
| Starting data | `database/seeders/sql/reference_data.sql` (the INSERTs of schema v4) |

## 9. Formulas and where they are computed

Labels as in Zoonotic_Formulas.docx.

| Formula | Code |
|---|---|
| M1 Rabies exposure category | `RabiesAssessment::categoryOf()`, `assess()` |
| M2 Head and neck rule | `RabiesAssessment::assess()` (body_regions.zone contains `head`) |
| M3 Dose dates | `DoseScheduler::forRegimen()` (Day 0 + `rabies_regimens.day_offsets`) |
| M4 RIG dose and volume | `RabiesAssessment::rigDose()` |
| M5 Antibiotics indication | `RabiesAssessment::plan()` |
| M6 Age (guardian under 18, staff 18+) | `PatientRules::age()`, `needsGuardian()`, `AccountService::staffRules()` |
| M7 Fever flag (37.8 °C) | `PatientRules::hasFever()` |
| M8 Missed dose | `PatientRules::isMissed()`, `ReminderService::markMissed()` |
| M9 Severity level | `SymptomMatcher::severity()`, `severityFor()` |
| M10 Leptospirosis classification | `CaseClassifier::leptospirosis()` |
| M11 Salmonellosis classification | `CaseClassifier::salmonellosis()` |
| A1 Symptom match score | `SymptomMatcher::rank()` |
| A2 and A10 Target class and risk cut-offs (mean, mean + SD) | `ml/zoonotic_ml/features.py` `class_of()` |
| A3 to A5 and the other inputs | `features.py` `features_at()` |
| A6 to A9 XGBoost | `model.py` `train_booster()` (multi:softprob, settings in `settings.py`) |
| A11, A12 Jenks and quantile | not in the backend (comparison only, in the prototype) |
| A13, A14 SHAP values and base value | `model.py` `shap_high()`, `base_values()`; stored in `shap_local_values` |
| A15 Global importance | `model.py` `global_importance()`; stored in `shap_global_importances` |
| A16 to A19 Accuracy, precision, recall, F1, AUC | `model.py` `evaluate()`; stored in `ml_model_evaluations` |

## 10. Decisions in this draft

- Roles: `administrator` = CHO / CESU, `co_admin` = center owner, `nurse`,
  `patient`. A Co-Admin and a nurse only see their own center's patients and
  cases. CHO / CESU sees the cases of every center and verifies or returns
  them, but sees the patient only as a code, age, sex and barangay.
- Patient names, birthdates, contact numbers and addresses are only returned
  to the center that registered the patient. The audit log stores `***` for
  these fields. Uploaded CSV columns that look like personal data (name,
  address, phone ...) are never read.
- Every response that holds a prediction, an assessment or a symptom match has
  a `disclaimer` field. The pages must show it.
- Rows from a CHO / CESU upload are stored as `source = 'cesu_annual'`,
  `period_type = 'monthly'`. For a month that has CESU rows, the model uses
  them; otherwise it uses approved center reports plus encoded cases.
- In upload files "rabies" means animal bite counts (ANIMAL_BITE); A82 means
  human rabies (RABIES).
- Schema v4.2: `case_counts.fk_cc_report` no longer has ON DELETE CASCADE.
  MySQL 8 refuses CASCADE on a column that a stored generated column
  (`report_key`) is computed from, so v4.1 only worked on MariaDB. The app
  deletes a report's counts itself, so nothing changes for the users.

## 11. Open questions (please decide)

1. **Laravel 12, not 13.** Laravel 13 needs PHP 8.3, and XAMPP ships PHP 8.2.
   The code moves to 13 without changes once the PCs have PHP 8.3.
2. **Five framework tables were added** that are not in the ERD:
   `migrations`, `personal_access_tokens` (sign-in tokens), `jobs`,
   `job_batches` and `failed_jobs` (the queue). Add them to the ERD, or keep
   them out of it as framework tables?
3. Uploaded monthly rows use the enum value `cesu_annual`. Rename it to
   `cesu_upload` in `case_counts.source`?
4. The leptospirosis findings and salmonellosis symptoms used for M10 / M11
   are checked but not stored, because there are no columns for them.
5. `salmonellosis_details.lab_test` has no rapid test (Typhidot) option.
6. Health advisories, health content and the RAG tables have models but no
   endpoints yet.
7. The web app is the v4.1 prototype served from `public/` (no Blade pages).
   Still on sample data: transfers, monthly reports, centers, accounts,
   vaccine stock, the disease module, the symptom checker and the patient
   portal.
8. There is no column that forces a user to change a temporary password.
9. There is no endpoint to change the answers of a saved case (only submit,
   verify and return). Should a returned case be editable, and should its
   dose schedule change with it?
10. `animal_bite_details.regimen` has no `prep` value, so PrEP for a
    Category I high-risk person is saved as `none`. `leptospirosis_details.lab_test`
    has no culture option.
