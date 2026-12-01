<?php

use App\Modules\Districts\Http\Controllers\DistrictController;
use Illuminate\Support\Facades\Route;

Route::get('districts/geojson', [DistrictController::class, 'geojson'])->name('districts.geojson');
Route::apiResource('districts', DistrictController::class)
    ->middlewareFor(['store', 'update', 'destroy'], 'throttle:geography-writes');
