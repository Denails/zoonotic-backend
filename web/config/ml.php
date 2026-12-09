<?php

/*
| Python ML package (../ml). Laravel starts it as a queued job; the dashboard
| never calls Python on page load, it only reads MySQL.
*/
return [
    // Python inside the ml/.venv (Windows: ..\ml\.venv\Scripts\python.exe)
    'python' => env('ML_PYTHON', 'python3'),
    'path' => env('ML_PATH', base_path('../ml')),
    'artifacts' => env('ML_ARTIFACTS', storage_path('app/ml')),
    'timeout' => (int) env('ML_TIMEOUT', 900),
];
