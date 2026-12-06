<?php

namespace App\Modules\ContestCore\Services\Sms;

use RuntimeException;

/**
 * SMS drivers of the contest (config contest.sms.driver, env CONTEST_SMS_DRIVER).
 */
enum SmsDriver: string
{
    /** No SMS: the code is returned by the API and shown on screen. */
    case Simulated = 'simulated';

    /** No SMS: the message is written to the application log. */
    case Log = 'log';

    /** Sending is refused. */
    case Disabled = 'disabled';

    /** Drivers that never reach a phone: anybody could log in with any number. */
    public function isFake(): bool
    {
        return $this === self::Simulated || $this === self::Log;
    }

    /**
     * Resolves the configured driver and refuses the fake ones in production.
     *
     * @throws RuntimeException on an unknown driver, or a fake driver in production.
     */
    public static function fromConfig(string $configured, string $environment): self
    {
        $driver = self::tryFrom($configured)
            ?? throw new RuntimeException("Pilote SMS inconnu : « {$configured} » (CONTEST_SMS_DRIVER). Valeurs possibles : simulated, log, disabled.");

        if ($driver->isFake() && $environment === 'production') {
            throw new RuntimeException(
                "Le pilote SMS « {$driver->value} » est interdit en production : n'importe qui pourrait se connecter avec n'importe quel numéro. "
                .'Configurez un vrai fournisseur ou CONTEST_SMS_DRIVER=disabled.'
            );
        }

        return $driver;
    }

    public function makeSender(): SmsSender
    {
        return match ($this) {
            self::Simulated => new SimulatedSmsSender,
            self::Log => new LogSmsSender,
            self::Disabled => new DisabledSmsSender,
        };
    }
}
