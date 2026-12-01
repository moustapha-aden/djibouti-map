<?php

use App\Modules\Regions\Http\Controllers\RegionController;
use Illuminate\Support\Facades\Route;

Route::get('regions/geojson', [RegionController::class, 'geojson'])->name('regions.geojson');
Route::apiResource('regions', RegionController::class)
    ->middlewareFor(['store', 'update', 'destroy'], 'throttle:geography-writes');
