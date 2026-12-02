<?php

use App\Modules\Districts\Http\Controllers\DistrictController;
use Illuminate\Support\Facades\Route;

Route::get('districts/geojson', [DistrictController::class, 'geojson'])->name('districts.geojson');
Route::apiResource('districts', DistrictController::class)
    // Reading is public; writes require an account allowed to manage geographic data.
    ->middlewareFor(['store', 'update', 'destroy'], ['auth:sanctum', 'can:manage-geography', 'throttle:geography-writes']);
