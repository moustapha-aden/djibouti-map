<?php

use App\Modules\Neighborhoods\Http\Controllers\NeighborhoodController;
use Illuminate\Support\Facades\Route;

Route::get('neighborhoods/geojson', [NeighborhoodController::class, 'geojson'])->name('neighborhoods.geojson');
Route::apiResource('neighborhoods', NeighborhoodController::class)
    // Reading is public; writes require an account allowed to manage geographic data.
    ->middlewareFor(['store', 'update', 'destroy'], ['auth:sanctum', 'can:manage-geography', 'throttle:geography-writes']);
