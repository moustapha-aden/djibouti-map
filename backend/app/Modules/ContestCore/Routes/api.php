<?php

use App\Modules\ContestCore\Http\Controllers\ContestAuthController;
use App\Modules\ContestCore\Http\Controllers\ContestCityController;
use App\Modules\ContestCore\Http\Controllers\ContestConfigController;
use App\Modules\ContestCore\Http\Controllers\ContestDashboardController;
use App\Modules\ContestCore\Http\Controllers\ContestSchoolController;
use App\Modules\ContestCore\Http\Controllers\ContestSettingsController;
use App\Modules\ContestCore\Http\Controllers\ParticipantAdminController;
use App\Modules\ContestCore\Http\Controllers\ParticipantController;
use App\Modules\ContestCore\Http\Controllers\ReferentController;
use Illuminate\Support\Facades\Route;

// Contest « Ma ville, mon patrimoine »: configuration, settings, cities, communes, schools.
Route::prefix('contest')->name('contest.')->group(function (): void {
    Route::get('config', ContestConfigController::class)->name('config');
    Route::get('cities', [ContestCityController::class, 'index'])->name('cities.index');
    Route::get('cities/{city}/communes', [ContestCityController::class, 'communes'])->whereNumber('city')->name('cities.communes');
    Route::get('schools', [ContestSchoolController::class, 'index'])->name('schools.index');

    // Participant login by SMS code (staff log in with their e-mail on /auth/login).
    Route::post('auth/otp', [ContestAuthController::class, 'requestCode'])->middleware('throttle:contest-otp')->name('auth.otp');
    Route::post('auth/verify', [ContestAuthController::class, 'verify'])->middleware('throttle:contest-otp-verify')->name('auth.verify');

    // The participant's own space.
    Route::middleware(['auth:sanctum', 'can:contest-participate'])->group(function (): void {
        Route::get('me', [ParticipantController::class, 'me'])->name('me');
        Route::get('reservation/communes', [ParticipantController::class, 'communes'])->name('reservation.communes');
        Route::post('guardian-consent/resend', [ParticipantController::class, 'resendGuardianCode'])->middleware('throttle:contest-otp')->name('guardian-consent.resend');
        Route::post('guardian-consent/verify', [ParticipantController::class, 'verifyGuardianCode'])->middleware('throttle:contest-otp-verify')->name('guardian-consent.verify');

        Route::middleware('throttle:contest-participant')->group(function (): void {
            Route::post('registration', [ParticipantController::class, 'register'])->name('registration');
            Route::post('teams', [ParticipantController::class, 'createTeam'])->name('teams.store');
            Route::post('teams/join', [ParticipantController::class, 'joinTeam'])->name('teams.join');
            Route::post('teams/leave', [ParticipantController::class, 'leaveTeam'])->name('teams.leave');
            Route::put('reservation', [ParticipantController::class, 'reserve'])->name('reservation.update');
            Route::delete('reservation', [ParticipantController::class, 'cancelReservation'])->name('reservation.destroy');
        });
    });

    // Pilots and administrators: read-only dashboard (aggregates, whole country, question Q20).
    Route::get('dashboard', ContestDashboardController::class)->middleware(['auth:sanctum', 'can:contest-monitor', 'throttle:contest-admin'])->name('dashboard');

    // Referents (their school) and administrators (every school): parental consents.
    Route::middleware(['auth:sanctum', 'can:contest-refer'])->group(function (): void {
        Route::get('referent/participants', [ReferentController::class, 'index'])->name('referent.participants');
        Route::post('participants/{participant}/guardian-consent', [ReferentController::class, 'approveConsent'])
            ->whereNumber('participant')->middleware('throttle:geography-writes')->name('participants.guardian-consent');
    });

    Route::middleware(['auth:sanctum', 'can:contest-administer'])->group(function (): void {
        Route::get('settings', [ContestSettingsController::class, 'show'])->name('settings.show');
        Route::get('cities/{city}/osm-schools', [ContestSchoolController::class, 'osmCandidates'])->whereNumber('city')->name('cities.osm-schools');

        Route::middleware('throttle:geography-writes')->group(function (): void {
            Route::patch('settings', [ContestSettingsController::class, 'update'])->name('settings.update');
            Route::patch('cities/{city}', [ContestCityController::class, 'update'])->whereNumber('city')->name('cities.update');
            Route::post('schools', [ContestSchoolController::class, 'store'])->name('schools.store');
            Route::patch('schools/{school}', [ContestSchoolController::class, 'update'])->whereNumber('school')->name('schools.update');
            Route::delete('schools/{school}', [ContestSchoolController::class, 'destroy'])->whereNumber('school')->name('schools.destroy');
        });
        // Participants and teams (names and phones visible here only).
        Route::get('admin/participants', [ParticipantAdminController::class, 'participants'])->name('admin.participants.index');
        Route::get('admin/teams', [ParticipantAdminController::class, 'teams'])->name('admin.teams.index');
        Route::middleware('throttle:contest-admin')->group(function (): void {
            Route::patch('admin/participants/{participant}', [ParticipantAdminController::class, 'update'])->whereNumber('participant')->name('admin.participants.update');
            Route::delete('admin/participants/{participant}', [ParticipantAdminController::class, 'destroy'])->whereNumber('participant')->name('admin.participants.destroy');
            Route::delete('admin/teams/{team}/members/{participant}', [ParticipantAdminController::class, 'removeMember'])->whereNumber(['team', 'participant'])->name('admin.teams.members.destroy');
            Route::post('admin/teams/{team}/dissolve', [ParticipantAdminController::class, 'dissolve'])->whereNumber('team')->name('admin.teams.dissolve');
        });
        Route::post('schools/import', [ContestSchoolController::class, 'import'])->middleware('throttle:geography-imports')->name('schools.import');
    });
});
