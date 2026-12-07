<?php

namespace App\Providers;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Services\Sms\SmsDriver;
use App\Modules\ContestCore\Services\Sms\SmsSender;
use App\Modules\ContestCore\Support\PhoneNumber;
use App\Modules\ContestTerritory\Support\TerritoryAccess;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Users\Enums\Permission;
use App\Support\DatabaseSafety;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Console\Events\CommandFinished;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Throwable;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Artisan commands that write data and are therefore journaled.
     *
     * @var list<string>
     */
    private const JOURNALED_COMMANDS = ['infrastructure:import-osm', 'geography:import', 'geography:import-osm-places', 'addressing:import-osm-streets'];

    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Contest SMS driver (config contest.sms.driver); fake drivers are refused in production.
        $this->app->singleton(SmsSender::class, fn (): SmsSender => SmsDriver::fromConfig(
            (string) config('contest.sms.driver'),
            (string) $this->app->environment(),
        )->makeSender());
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // migrate:fresh / refresh / reset / rollback and db:wipe are refused on non-disposable databases.
        DB::prohibitDestructiveCommands(DatabaseSafety::shouldProhibitDestructiveCommands(
            DatabaseSafety::currentDatabase(),
            (bool) config('database.allow_destructive_commands'),
        ));

        // The application refuses to start with a fake SMS driver in production.
        SmsDriver::fromConfig((string) config('contest.sms.driver'), (string) $this->app->environment());

        $this->configureRateLimiting();
        $this->configureAuthorization();
        $this->journalImportCommands();

        Password::defaults(fn () => Password::min(10)->letters()->numbers());
    }

    /**
     * Rate limits per client IP. Writes are stricter; imports (large files) the strictest.
     * Login and registration are limited per IP and per e-mail address (brute force).
     */
    private function configureRateLimiting(): void
    {
        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(300)->by($request->ip()));
        RateLimiter::for('geography-writes', fn (Request $request) => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('geography-imports', fn (Request $request) => Limit::perMinute(5)->by($request->ip()));
        // Field synchronisation: a phone may send a day of surveys at once.
        RateLimiter::for('address-sync', fn (Request $request) => Limit::perMinute(120)->by('address-sync:'.($request->user()?->id ?? $request->ip())));
        RateLimiter::for('auth', fn (Request $request) => [
            Limit::perMinute(10)->by('auth-ip:'.$request->ip()),
            Limit::perMinute(5)->by('auth-account:'.($request->filled('email')
                ? Str::lower((string) $request->input('email'))
                : 'user-'.($request->user()?->id ?? $request->ip()))),
        ]);

        // Contest SMS codes: each SMS will be paid for. 3 codes per 10 minutes for one number
        // (the parent's number for a consent code), 10 per hour from one IP address.
        RateLimiter::for('contest-otp', fn (Request $request) => [
            Limit::perMinutes(10, 3)->by('contest-otp-phone:'.(PhoneNumber::normalize((string) $request->input('phone')) ?? 'user-'.($request->user()?->id ?? $request->ip()))),
            Limit::perHour(10)->by('contest-otp-ip:'.$request->ip()),
        ]);
        // Typing codes (5 attempts per code are also counted in the database).
        RateLimiter::for('contest-otp-verify', fn (Request $request) => [
            Limit::perMinute(10)->by('contest-verify-ip:'.$request->ip()),
            Limit::perMinute(5)->by('contest-verify:'.(PhoneNumber::normalize((string) $request->input('phone')) ?? 'user-'.($request->user()?->id ?? $request->ip()))),
        ]);
        RateLimiter::for('contest-participant', fn (Request $request) => Limit::perMinute(30)->by('contest-participant:'.($request->user()?->id ?? $request->ip())));
        RateLimiter::for('contest-submissions', fn (Request $request) => Limit::perMinute(20)->by('contest-submissions:'.($request->user()?->id ?? $request->ip())));
        RateLimiter::for('contest-moderation', fn (Request $request) => Limit::perMinute(60)->by('contest-moderation:'.($request->user()?->id ?? $request->ip())));
        RateLimiter::for('contest-judging', fn (Request $request) => Limit::perMinute(120)->by('contest-judging:'.($request->user()?->id ?? $request->ip())));
        RateLimiter::for('contest-admin', fn (Request $request) => Limit::perMinute(60)->by('contest-admin:'.($request->user()?->id ?? $request->ip())));
        RateLimiter::for('contest-exports', fn (Request $request) => Limit::perMinute(10)->by('contest-exports:'.($request->user()?->id ?? $request->ip())));
    }

    /**
     * Abilities of the roles (see UserRole::permissions()). An inactive account has none.
     *
     * - modify-record: a manager may edit or delete a record unless it is official;
     *   official records are reserved to users who can certify data (administrators).
     */
    private function configureAuthorization(): void
    {
        foreach (Permission::cases() as $permission) {
            Gate::define($permission->value, fn (User $user): bool => $user->hasPermission($permission));
        }

        // Contest staff: closed communes and excluded zones (see TerritoryAccess).
        Gate::define('view-contest-territory', fn (User $user): bool => TerritoryAccess::canSeeAll($user));

        Gate::define('modify-record', function (User $user, Model $record): bool {
            if (! $user->hasPermission(Permission::ManageGeography)) {
                return false;
            }

            return $record->getAttribute('data_status') !== DataStatus::Official
                || $user->hasPermission(Permission::CertifyData);
        });
    }

    /**
     * Import commands run from the console are journaled (actor "console"), without
     * modifying the commands themselves. Dry runs write nothing and are not journaled.
     */
    private function journalImportCommands(): void
    {
        Event::listen(function (CommandFinished $event): void {
            if (! in_array($event->command, self::JOURNALED_COMMANDS, true) || $event->input->hasParameterOption('--dry-run')) {
                return;
            }

            try {
                if (! Schema::hasTable('audit_logs')) {
                    return;
                }
                app(AuditLogger::class)->record('imported', 'command', null, $event->command, [
                    'command' => (string) $event->input,
                    'exit_code' => $event->exitCode,
                ]);
            } catch (Throwable $exception) {
                // The import itself is already committed: never turn it into a failure.
                Log::warning('Journal d\'activité : commande non journalisée', ['command' => $event->command, 'error' => $exception->getMessage()]);
            }
        });
    }
}
