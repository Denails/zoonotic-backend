"""zoonotic_ml: XGBoost + SHAP risk model for the zoonotic disease system.

Laravel runs it as a queued job (php artisan queue:work):
    python -m zoonotic_ml train   --disease ANIMAL_BITE --user 1
    python -m zoonotic_ml predict --disease ANIMAL_BITE --user 1
It reads case_counts from MySQL and writes the model, its evaluation, SHAP
values, predictions and alerts back to MySQL. The dashboard only reads them.
"""
__version__ = '1.0.0'
