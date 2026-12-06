<?php

namespace App\Modules\ContestCore\Services\Sms;

/**
 * Development and demonstrations: nothing is sent, the caller returns the code to the
 * interface, which shows it in a banner at the top of the screen.
 */
final class SimulatedSmsSender implements SmsSender
{
    public function send(string $phone, string $message): void
    {
        // Nothing leaves the server: the code is shown on screen by the caller.
    }

    public function isSimulated(): bool
    {
        return true;
    }
}
