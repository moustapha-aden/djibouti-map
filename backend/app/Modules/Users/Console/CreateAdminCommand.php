<?php

namespace App\Modules\Users\Console;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

/**
 * Bootstraps the first administrator (public registration only creates readers).
 * The password is typed interactively (hidden): it never appears in the shell history.
 */
#[Signature('users:create-admin
    {email : Adresse e-mail de l\'administrateur}
    {--name= : Nom affiché (création uniquement)}
    {--password-env= : Nom d\'une variable d\'environnement contenant le mot de passe (installation automatisée)}')]
#[Description('Crée un compte administrateur, ou donne le rôle administrateur à un compte existant.')]
class CreateAdminCommand extends Command
{
    public function handle(AuditLogger $audit): int
    {
        $email = Str::lower(trim((string) $this->argument('email')));
        if (Validator::make(['email' => $email], ['email' => ['required', 'email', 'max:255']])->fails()) {
            $this->error('Adresse e-mail invalide.');

            return self::INVALID;
        }

        $user = User::query()->where('email', $email)->first();

        if ($user !== null) {
            if ($user->role === UserRole::Admin && $user->is_active) {
                $this->info("{$email} est déjà administrateur.");

                return self::SUCCESS;
            }
            if (! $this->confirm("Donner le rôle Administrateur au compte existant {$email} ?")) {
                return self::FAILURE;
            }

            DB::transaction(function () use ($user, $audit): void {
                $before = ['role' => $user->role->value, 'is_active' => $user->is_active];
                $user->role = UserRole::Admin;
                $user->is_active = true;
                $user->save();
                $audit->record('role_changed', 'user', $user->id, $user->auditLabel(), AuditLogger::diff(
                    $before, ['role' => UserRole::Admin->value, 'is_active' => true], ['role', 'is_active'],
                ));
            });
            $this->info("{$email} est maintenant administrateur.");

            return self::SUCCESS;
        }

        $name = trim((string) ($this->option('name') ?: $this->ask('Nom affiché')));
        if ($variable = $this->option('password-env')) {
            // Never on the command line itself: the value would stay in the shell history.
            $password = $confirmation = (string) getenv((string) $variable);
            if ($password === '') {
                $this->error("La variable d'environnement {$variable} est vide ou absente.");

                return self::INVALID;
            }
        } else {
            $password = (string) $this->secret('Mot de passe (10 caractères minimum, lettres et chiffres)');
            $confirmation = (string) $this->secret('Confirmer le mot de passe');
        }

        $validator = Validator::make(
            ['name' => $name, 'password' => $password, 'password_confirmation' => $confirmation],
            ['name' => ['required', 'string', 'max:255'], 'password' => ['required', 'confirmed', Password::defaults()]],
        );
        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::INVALID;
        }

        DB::transaction(function () use ($name, $email, $password, $audit): void {
            $user = new User(['name' => $name, 'email' => $email, 'password' => $password]);
            $user->role = UserRole::Admin;
            $user->email_verified_at = now();
            $user->save();
            $audit->record('user_created', 'user', $user->id, $user->auditLabel(), ['role' => UserRole::Admin->value]);
        });

        $this->info("Administrateur {$email} créé.");

        return self::SUCCESS;
    }
}
