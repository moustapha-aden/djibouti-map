<?php

use App\Modules\ContestJudging\Http\Controllers\JudgingAdminController;
use App\Modules\ContestJudging\Http\Controllers\JudgingController;
use App\Modules\ContestJudging\Http\Controllers\RankingController;
use Illuminate\Support\Facades\Route;

// Jury: validated photos without any information about their author.
Route::prefix('contest/judging')->name('contest.judging.')->middleware('auth:sanctum')->group(function (): void {
    Route::middleware('can:contest-judge')->group(function (): void {
        Route::get('photos', [JudgingController::class, 'index'])->name('index');
        Route::get('photos/{submission}', [JudgingController::class, 'show'])->whereNumber('submission')->name('show');
        Route::get('photos/{submission}/photo', [JudgingController::class, 'photo'])->whereNumber('submission')->name('photo');
        Route::put('photos/{submission}/score', [JudgingController::class, 'score'])->whereNumber('submission')->middleware('throttle:contest-judging')->name('score');
    });

    // Administrators (never jurors themselves): progress, opening and closing.
    Route::middleware('can:contest-administer')->group(function (): void {
        Route::get('progress', [JudgingAdminController::class, 'progress'])->name('progress');
        Route::put('state', [JudgingAdminController::class, 'setState'])->middleware('throttle:contest-judging')->name('state');
        Route::get('ranking', [RankingController::class, 'index'])->name('ranking');
        Route::get('ranking/export', [RankingController::class, 'export'])->middleware('throttle:contest-exports')->name('ranking.export');
    });
});
