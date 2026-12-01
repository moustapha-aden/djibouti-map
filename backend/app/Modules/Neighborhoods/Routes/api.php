<?php

use App\Modules\Neighborhoods\Http\Controllers\NeighborhoodController;
use Illuminate\Support\Facades\Route;

Route::get('neighborhoods/geojson', [NeighborhoodController::class, 'geojson'])->name('neighborhoods.geojson');
Route::apiResource('neighborhoods', NeighborhoodController::class)
    ->middlewareFor(['store', 'update', 'destroy'], 'throttle:geography-writes');
