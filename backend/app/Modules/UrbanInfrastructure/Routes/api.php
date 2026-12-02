<?php

use App\Modules\UrbanInfrastructure\Http\Controllers\FacilityController;
use Illuminate\Support\Facades\Route;

Route::get('facilities/geojson', [FacilityController::class, 'geojson'])->name('facilities.geojson');
Route::get('facilities/summary', [FacilityController::class, 'summary'])->name('facilities.summary');
Route::apiResource('facilities', FacilityController::class)
    // Reading is public; writes require an account allowed to manage geographic data.
    ->middlewareFor(['store', 'update', 'destroy'], ['auth:sanctum', 'can:manage-geography', 'throttle:geography-writes']);
