<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\Users\Enums\UserRole;
use App\Modules\Users\Support\PasswordGenerator;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * First administrator of the platform: `php artisan db:seed` creates it directly.
 *
 * - Local development (APP_ENV=local): password "password", set at every seed.
 * - Any other environment: random password shown ONCE in the console, and an existing
 *   account keeps its password (a known password must never reach a server).
 */
class AdminUserSeeder extends Seeder
{
    public const EMAIL = 'moustapha.aden@hypercube.dj';

    public const NAME = 'Moustapha Aden';

    /** Local development only. */
    public const LOCAL_PASSWORD = 'password';

    public function run(AuditLogger $audit): void
    {
        $local = app()->environment('local');
        $existing = User::query()->where('email', self::EMAIL)->first();

        if ($existing !== null) {
            DB::transaction(function () use ($existing, $audit, $local): void {
                $before = ['role' => $existing->role->value, 'is_active' => $existing->is_active];
                $existing->role = UserRole::Admin;
                $existing->is_active = true;
                if ($local) {
                    $existing->password = self::LOCAL_PASSWORD;
                }
                $existing->save();
                $changes = AuditLogger::diff($before, ['role' => UserRole::Admin->value, 'is_active' => true], ['role', 'is_active']);
                if ($changes !== []) {
                    $audit->record('role_changed', 'user', $existing->id, $existing->auditLabel(), $changes);
                }
                if ($local) {
                    $audit->record('password_reset', 'user', $existing->id, $existing->auditLabel(), ['source' => 'seeder (local)']);
                }
            });
            $this->command?->info(self::EMAIL.' est administrateur'.($local ? ' — mot de passe local : '.self::LOCAL_PASSWORD : ' (mot de passe inchangé).'));

            return;
        }

        $password = $local ? self::LOCAL_PASSWORD : PasswordGenerator::generate();

        DB::transaction(function () use ($password, $audit): void {
            $user = new User(['name' => self::NAME, 'email' => self::EMAIL, 'password' => $password]);
            $user->role = UserRole::Admin;
            $user->email_verified_at = now();
            $user->save();
            $audit->record('user_created', 'user', $user->id, $user->auditLabel(), ['role' => UserRole::Admin->value]);
        });

        $this->command?->info('Administrateur '.self::EMAIL.' créé.');
        $this->command?->warn($local
            ? 'Mot de passe local : '.self::LOCAL_PASSWORD
            : "Mot de passe (affiché une seule fois, à changer dans « Mon compte ») : {$password}");
    }
}
