<?php

use Illuminate\Support\Facades\Route;

// The web app (public/index.html and public/js, css, vendor) talks to /api on the same server.
Route::get('/', function () {
    return is_file(public_path('index.html'))
        ? response()->file(public_path('index.html'), ['Cache-Control' => 'no-cache'])
        : view('welcome');
});
