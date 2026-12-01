<?php

use App\Http\Controllers\Api\V1\StatusController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API v1
|--------------------------------------------------------------------------
|
| Every route is served under /api/v1. Each module declares its own routes
| in app/Modules/{Module}/Routes/api.php, loaded automatically below.
|
*/

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    Route::get('status', StatusController::class)->name('status');

    foreach (glob(app_path('Modules/*/Routes/api.php')) ?: [] as $moduleRoutes) {
        require $moduleRoutes;
    }
});
