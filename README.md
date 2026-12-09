# Zoonotic Risk GenSan: backend and web app, draft 3.1

- **Start here: [DEPLOY.md](DEPLOY.md)**: update your laptop, a free public link from the laptop
  (Cloudflare), and a free server that stays on (Oracle Cloud).
- `web/`: Laravel 12 API, and the web app in `web/public` (the v4.1 prototype, connected through
  `web/public/js/live.js` and `web/public/js/live-staff.js`). Details: [web/README.md](web/README.md) (setup, demo accounts, formulas map,
  open questions) and [web/docs/API.md](web/docs/API.md) (all endpoints).
- `ml/`: Python risk model (XGBoost + SHAP). See [ml/README.md](ml/README.md).
- `deploy/setup-ubuntu.sh`: one-step install on an Ubuntu 24.04 server.
- `start-demo-windows.bat`: double-click to start the server (and the public link) on Windows.
- `tools/`: scripts used to make the migrations from schema v4.

## Changes in 3.1

- Fix for Windows: training and prediction from the web page stopped with *WinError 10106*, because
  `php artisan serve` passes only the `.env` values to Python. `MlRunner` now passes the system
  variables (SYSTEMROOT, PATH, TEMP...) itself.

## Changes from draft 2

- The center screens are connected (nurse and Co-Admin): Patients (register, edit, portal account),
  New case (rabies exposure, leptospirosis, salmonellosis; submit or save a draft), Cases and
  verification (submit, verify, return), Vaccinations (given, undo, missed, remind, reschedule)
  and the counts on the nurse dashboard.
- New: `GET /api/center/workspace` (everything those screens need in one answer) and
  `POST /api/vaccinations/{dose}/undo`. No database changes.
- Not yet: changing the answers of a saved case, cases for diseases the CHO / CESU adds, lab results
  and follow-ups on the Leptospirosis and Salmonellosis screens, transfers, monthly reports, stock.

## Changes from draft 1

- The web app is served by the backend at `/`. Connected: sign-in, Data Upload, Model Training,
  Risk Map & XAI, early warnings, the dashboard risk card. Other screens show sample data with a note.
- New: `GET /api/health`, `GET /api/admin/stored-data`; training settings in `POST /api/admin/models/train`;
  `/api/risk-map/predictive` also returns every SHAP value and the model; upload `counts`.
- Training also saves each class's AUC and training rows, and for High the ROC points and the alert
  threshold table (inside `ml_model_evaluations.per_class_metrics`, no new columns).
- `php artisan ml:demo` trains and publishes every disease in one step.
- Demo data: cho.nurse, centera.nurse and centera.owner receive early warnings (alert designations).
- `QUEUE_CONNECTION=sync` by default; `artifact_path` is no longer sent to the browser.
