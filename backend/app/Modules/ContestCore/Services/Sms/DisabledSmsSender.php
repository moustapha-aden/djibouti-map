<?php

namespace App\Modules\ContestCore\Services\Sms;

/**
 * No SMS provider configured: every sending is refused.
 */
final class DisabledSmsSender implements SmsSender
{
    public function send(string $phone, string $message): void
    {
        throw new SmsUnavailableException;
    }

    public function isSimulated(): bool
    {
        return false;
    }
}
