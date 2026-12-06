<?php

use App\Modules\Regions\Http\Controllers\RegionController;
use Illuminate\Support\Facades\Route;

Route::get('regions/geojson', [RegionController::class, 'geojson'])->name('regions.geojson');
Route::apiResource('regions', RegionController::class)
    // Reading is public; writes require an account allowed to manage geographic data.
    ->middlewareFor(['store', 'update', 'destroy'], ['auth:sanctum', 'can:manage-geography', 'throttle:geography-writes']);
