<?php

use App\Modules\Addressing\Http\Controllers\AddressController;
use App\Modules\Addressing\Http\Controllers\StreetController;
use Illuminate\Support\Facades\Route;

// Streets: public reading, writes for managers (commune validation: administrators).
Route::get('streets/geojson', [StreetController::class, 'geojson'])->name('streets.geojson');
Route::apiResource('streets', StreetController::class)
    ->middlewareFor(['store', 'update', 'destroy'], ['auth:sanctum', 'can:manage-geography', 'throttle:geography-writes']);

// Addresses: public reading of validated addresses; proposals and photos for staff only.
Route::get('addresses/geojson', [AddressController::class, 'geojson'])->name('addresses.geojson');
Route::get('addresses', [AddressController::class, 'index'])->name('addresses.index');
Route::get('addresses/{address}', [AddressController::class, 'show'])->whereNumber('address')->name('addresses.show');

Route::middleware(['auth:sanctum', 'throttle:address-sync'])->group(function (): void {
    Route::post('addresses', [AddressController::class, 'store'])->middleware('can:collect-addresses')->name('addresses.store');
    Route::patch('addresses/{address}', [AddressController::class, 'update'])->name('addresses.update');
    Route::delete('addresses/{address}', [AddressController::class, 'destroy'])->name('addresses.destroy');
    Route::post('addresses/{address}/validate', [AddressController::class, 'validateAddress'])->middleware('can:validate-addresses')->name('addresses.validate');
    Route::post('addresses/{address}/reject', [AddressController::class, 'reject'])->middleware('can:validate-addresses')->name('addresses.reject');
    Route::get('addresses/{address}/photo', [AddressController::class, 'photo'])->name('addresses.photo');
});
