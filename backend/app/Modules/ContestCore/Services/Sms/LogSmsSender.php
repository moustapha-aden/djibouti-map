<?php

namespace App\Modules\ContestCore\Services\Sms;

use App\Modules\ContestCore\Support\PhoneNumber;
use Illuminate\Support\Facades\Log;

/**
 * Development: the message is written to the application log instead of being sent.
 */
final class LogSmsSender implements SmsSender
{
    public function send(string $phone, string $message): void
    {
        Log::info('SMS du concours (non envoyé, pilote « log »)', ['to' => PhoneNumber::mask($phone), 'message' => $message]);
    }

    public function isSimulated(): bool
    {
        return false;
    }
}
