<?php

use App\Modules\Administration\Http\Controllers\AuditLogController;
use App\Modules\Administration\Http\Controllers\UserAdminController;
use Illuminate\Support\Facades\Route;

Route::prefix('admin')->name('admin.')->middleware('auth:sanctum')->group(function (): void {
    Route::middleware('can:manage-users')->group(function (): void {
        Route::get('users', [UserAdminController::class, 'index'])->name('users.index');
        Route::post('users', [UserAdminController::class, 'store'])->name('users.store');
        Route::patch('users/{user}', [UserAdminController::class, 'update'])->name('users.update');
    });
    Route::get('audit-logs', [AuditLogController::class, 'index'])->middleware('can:view-audit-logs')->name('audit-logs.index');
});
