<?php

namespace App\Modules\Users\Console;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\Users\Services\SessionTerminator;
use App\Modules\Users\Support\PasswordGenerator;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Forgotten or mistyped password: a new one is generated and shown once (to be changed in
 * "Mon compte"). Every open session of the account is closed and the reset is journaled.
 */
#[Signature('users:reset-password {email : Adresse e-mail du compte}')]
#[Description('Génère un nouveau mot de passe pour un compte (affiché une seule fois).')]
class ResetPasswordCommand extends Command
{
    public function handle(AuditLogger $audit, SessionTerminator $sessions): int
    {
        $email = Str::lower(trim((string) $this->argument('email')));
        $user = User::query()->where('email', $email)->first();
        if ($user === null) {
            $this->error("Aucun compte avec l'adresse {$email}.");

            return self::FAILURE;
        }

        $password = PasswordGenerator::generate();
        DB::transaction(function () use ($user, $password, $audit): void {
            $user->password = $password;
            $user->must_change_password = true;
            $user->save();
            $audit->record('password_reset', 'user', $user->id, $user->auditLabel());
        });
        $sessions->terminateOtherSessions($user);

        $this->info("Nouveau mot de passe pour {$email} (affiché une seule fois, à changer dans « Mon compte ») :");
        $this->line('');
        $this->line("    {$password}");
        $this->line('');
        $this->comment('Les tirets font partie du mot de passe. Aucun caractère ambigu (0/O, 1/l/I).');

        return self::SUCCESS;
    }
}
