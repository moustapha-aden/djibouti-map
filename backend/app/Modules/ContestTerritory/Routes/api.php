<?php

use App\Modules\ContestTerritory\Http\Controllers\CommuneController;
use App\Modules\ContestTerritory\Http\Controllers\ExcludedZoneController;
use Illuminate\Support\Facades\Route;

// Contest territory: communes (open ones are public; outline = district of the map) and
// excluded zones (staff only).
Route::prefix('contest')->name('contest.')->group(function (): void {
    Route::get('communes', [CommuneController::class, 'index'])->name('communes.index');
    Route::get('communes/geojson', [CommuneController::class, 'geojson'])->name('communes.geojson');

    Route::middleware(['auth:sanctum', 'can:contest-map', 'throttle:geography-writes'])->group(function (): void {
        Route::patch('communes/{district}', [CommuneController::class, 'update'])->whereNumber('district')->name('communes.update');

        Route::post('excluded-zones', [ExcludedZoneController::class, 'store'])->name('excluded-zones.store');
        Route::patch('excluded-zones/{zone}', [ExcludedZoneController::class, 'update'])->whereNumber('zone')->name('excluded-zones.update');
        Route::delete('excluded-zones/{zone}', [ExcludedZoneController::class, 'destroy'])->whereNumber('zone')->name('excluded-zones.destroy');
    });

    Route::middleware(['auth:sanctum', 'can:view-contest-territory'])->group(function (): void {
        Route::get('excluded-zones', [ExcludedZoneController::class, 'index'])->name('excluded-zones.index');
        Route::get('excluded-zones/geojson', [ExcludedZoneController::class, 'geojson'])->name('excluded-zones.geojson');
    });
});
