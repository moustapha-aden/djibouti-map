<?php

use App\Modules\ContestSubmissions\Http\Controllers\ModerationController;
use App\Modules\ContestSubmissions\Http\Controllers\SubmissionAdminController;
use App\Modules\ContestSubmissions\Http\Controllers\SubmissionController;
use Illuminate\Support\Facades\Route;

// Contest photos sent by the participants (moderation and jury come in the next lots).
Route::prefix('contest')->name('contest.')->middleware(['auth:sanctum', 'can:contest-participate'])->group(function (): void {
    Route::get('me/territory', [SubmissionController::class, 'territory'])->name('me.territory');
    Route::get('submissions', [SubmissionController::class, 'index'])->name('submissions.index');
    Route::get('submissions/{submission}/photo', [SubmissionController::class, 'photo'])->whereNumber('submission')->name('submissions.photo');

    Route::middleware('throttle:contest-submissions')->group(function (): void {
        Route::post('submissions', [SubmissionController::class, 'store'])->name('submissions.store');
        Route::post('submissions/{submission}/correction', [SubmissionController::class, 'correct'])->whereNumber('submission')->name('submissions.correct');
    });
});

// Moderation (pseudonymised: the author is only known by their pseudonym).
Route::prefix('contest/moderation')->name('contest.moderation.')->middleware(['auth:sanctum', 'can:contest-moderate'])->group(function (): void {
    Route::get('reasons', [ModerationController::class, 'reasons'])->name('reasons');
    Route::get('submissions', [ModerationController::class, 'index'])->name('index');
    Route::get('submissions/{submission}', [ModerationController::class, 'show'])->whereNumber('submission')->name('show');
    Route::get('submissions/{submission}/photo', [ModerationController::class, 'photo'])->whereNumber('submission')->name('photo');
    Route::post('submissions/{submission}/decision', [ModerationController::class, 'decide'])->whereNumber('submission')->middleware('throttle:contest-moderation')->name('decide');
});

// Photo library (administrators): the author is visible here, never to moderators or jurors.
Route::prefix('contest/admin/submissions')->name('contest.admin.submissions.')->middleware(['auth:sanctum', 'can:contest-administer', 'throttle:contest-admin'])->group(function (): void {
    Route::get('/', [SubmissionAdminController::class, 'index'])->name('index');
    Route::get('export', [SubmissionAdminController::class, 'export'])->middleware('throttle:contest-exports')->name('export');
    Route::post('{submission}/withdraw', [SubmissionAdminController::class, 'withdraw'])->whereNumber('submission')->name('withdraw');
    Route::post('{submission}/reinstate', [SubmissionAdminController::class, 'reinstate'])->whereNumber('submission')->name('reinstate');
});
