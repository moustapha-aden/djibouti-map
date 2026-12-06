<?php

use App\Modules\ContestTerritory\Http\Controllers\ExcludedZoneController;
use App\Modules\ContestTerritory\Http\Controllers\SectorController;
use Illuminate\Support\Facades\Route;

// Contest territory: sectors (published ones are public) and excluded zones (staff only).
Route::prefix('contest')->name('contest.')->group(function (): void {
    Route::get('sectors', [SectorController::class, 'index'])->name('sectors.index');
    Route::get('sectors/geojson', [SectorController::class, 'geojson'])->name('sectors.geojson');
    Route::get('sectors/{sector}', [SectorController::class, 'show'])->whereNumber('sector')->name('sectors.show');

    Route::middleware(['auth:sanctum', 'can:contest-map'])->group(function (): void {
        Route::get('sectors/overlaps', [SectorController::class, 'overlaps'])->name('sectors.overlaps');
        Route::get('sectors/{sector}/versions', [SectorController::class, 'versions'])->whereNumber('sector')->name('sectors.versions');

        Route::middleware('throttle:geography-writes')->group(function (): void {
            Route::post('sectors', [SectorController::class, 'store'])->name('sectors.store');
            Route::patch('sectors/{sector}', [SectorController::class, 'update'])->whereNumber('sector')->name('sectors.update');
            Route::post('sectors/{sector}/status', [SectorController::class, 'status'])->whereNumber('sector')->name('sectors.status');
            Route::delete('sectors/{sector}', [SectorController::class, 'destroy'])->whereNumber('sector')->name('sectors.destroy');

            Route::post('excluded-zones', [ExcludedZoneController::class, 'store'])->name('excluded-zones.store');
            Route::patch('excluded-zones/{zone}', [ExcludedZoneController::class, 'update'])->whereNumber('zone')->name('excluded-zones.update');
            Route::delete('excluded-zones/{zone}', [ExcludedZoneController::class, 'destroy'])->whereNumber('zone')->name('excluded-zones.destroy');
        });
    });

    Route::middleware(['auth:sanctum', 'can:view-contest-territory'])->group(function (): void {
        Route::get('excluded-zones', [ExcludedZoneController::class, 'index'])->name('excluded-zones.index');
        Route::get('excluded-zones/geojson', [ExcludedZoneController::class, 'geojson'])->name('excluded-zones.geojson');
    });
});
