# zoonotic_ml: risk prediction (XGBoost + SHAP)

Python package that trains the risk model and makes the monthly prediction.
Laravel starts it as a queued job (`app/Jobs/TrainModelJob.php`,
`app/Jobs/RunPredictionJob.php`) through `app/Services/Ml/MlRunner.php`. It
reads and writes the same MySQL database. The last line it prints is one JSON
object, which Laravel reads.

## Install

Python 3.10 to 3.12.

```
cd backend/ml
python -m venv .venv
.venv\Scripts\activate            (Ubuntu: source .venv/bin/activate)
pip install -r requirements.txt
```

Then set `ML_PYTHON` in `web/.env` to this Python (see web/README.md, section 5).

## Commands

Laravel passes the database settings from its own `.env` (DB_HOST, DB_PORT,
DB_DATABASE, DB_USERNAME, DB_PASSWORD, ML_ARTIFACTS, APP_TIMEZONE). To run by
hand, set the same environment variables first.

```
python -m zoonotic_ml train     --disease ANIMAL_BITE [--user 1] [--activate] [--notes "..."]
                                [--trees 100] [--depth 3] [--eta 0.1] [--reg-lambda 1] [--gamma 0]
                                [--min-child-weight 1] [--test-months 6] [--theta 0.5]
python -m zoonotic_ml predict   --disease ANIMAL_BITE [--user 1] [--model 3] [--publish]
python -m zoonotic_ml check-csv tests/sample_monthly_counts.csv --disease ANIMAL_BITE
```

`check-csv` trains on a CSV without the database. It is there to compare the
results with the v4 prototype and the Colab notebook.

## What it does

| Step | File | Formula |
|---|---|---|
| Monthly counts per barangay. A month with CESU / CHO upload rows uses them; other months use approved center reports plus encoded cases | `db.py` `monthly_records()` | |
| Inputs per barangay and month: last month, same month last year, 3-month trend, 12-month average, share of Category III (animal bites), next month rainy (leptospirosis), cases in neighboring barangays | `features.py` `features_at()` | A3, A4, A5 |
| Target: Low if next month's count <= the barangay's 12-month mean, Moderate if <= mean + SD, else High | `features.py` `class_of()` | A2, A10 |
| XGBoost, `multi:softprob`, 3 classes, 100 trees, depth 3, learning rate 0.1, lambda 1 | `model.py` `train_booster()`, `settings.py` | A6 to A9 |
| Test set: the last 6 target months (no future data in training) | `model.py` `fit()` | |
| Accuracy, macro precision, recall and F1, AUC for High, confusion matrix; per class also AUC and training rows, and for High the ROC points and the alert counts at θ 0.2 to 0.8 (saved in `per_class_metrics`) | `model.py` `evaluate()` | A16 to A19 |
| SHAP for the High class (TreeExplainer), global importance = mean of absolute SHAP on the test set | `model.py` `shap_high()`, `global_importance()` | A13 to A15 |
| Prediction for next month: risk level = the most likely class; alert when P(High) >= 0.5 | `predict.py` | A10 |

## Tables it writes

- train: `ml_models` (status `candidate`, or `active` with `--activate`),
  `ml_model_features`, `ml_model_evaluations`, `shap_global_importances`,
  `ml_model_training_data`. The model file is saved as
  `<ML_ARTIFACTS>/<disease>_<version>.json`.
- predict: `prediction_runs`, `predictions` (one per barangay),
  `shap_local_values` (every input, High class), `alerts` (with the top 3
  factors that raised the risk).

## Tests

```
pytest
```

The third test needs `tests/sample_monthly_counts.csv` (included) and checks
that ANIMAL_BITE gives accuracy 0.622, F1 0.497 and AUC (High) 0.778, the same
as the v4 prototype.

## Known limits

- Leptospirosis and salmonellosis have few cases per barangay and month, so
  their models mostly predict Low. This is a data limit, not a code error.
- Neighboring barangays and the rainy months are fixed lists in `features.py`.
