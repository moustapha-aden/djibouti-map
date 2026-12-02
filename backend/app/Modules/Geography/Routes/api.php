<?php

use App\Modules\Geography\Http\Controllers\GeographyController;
use Illuminate\Support\Facades\Route;

Route::prefix('geography')->name('geography.')->group(function (): void {
    Route::get('search', [GeographyController::class, 'search'])->name('search');
    Route::get('summary', [GeographyController::class, 'summary'])->name('summary');
    Route::post('{level}/import', [GeographyController::class, 'import'])
        ->middleware(['auth:sanctum', 'can:manage-geography', 'throttle:geography-imports'])
        ->name('import');
});
