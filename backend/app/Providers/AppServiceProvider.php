<?php

namespace App\Providers;

use App\Support\DatabaseSafety;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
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

        $this->configureRateLimiting();
    }

    /**
     * Rate limits per client IP. Writes are stricter; imports (large files) the strictest.
     * Authentication and roles arrive with the Users / Administration modules.
     */
    private function configureRateLimiting(): void
    {
        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(300)->by($request->ip()));
        RateLimiter::for('geography-writes', fn (Request $request) => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('geography-imports', fn (Request $request) => Limit::perMinute(5)->by($request->ip()));
    }
}
