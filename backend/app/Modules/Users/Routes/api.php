<?php

use App\Modules\Users\Http\Controllers\AuthController;
use App\Modules\Users\Http\Controllers\ProfileController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->name('auth.')->group(function (): void {
    Route::get('user', [AuthController::class, 'user'])->name('user');
    // No public registration: accounts are created by an administrator (POST /admin/users).
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:auth')->name('login');
    Route::post('logout', [AuthController::class, 'logout'])->middleware('auth:sanctum')->name('logout');
});

Route::prefix('profile')->name('profile.')->middleware('auth:sanctum')->group(function (): void {
    Route::put('/', [ProfileController::class, 'update'])->name('update');
    Route::put('password', [ProfileController::class, 'password'])->middleware('throttle:auth')->name('password');
});
