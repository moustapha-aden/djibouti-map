<?php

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
