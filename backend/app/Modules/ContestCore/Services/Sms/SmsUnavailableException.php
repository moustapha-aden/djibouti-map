<?php

namespace App\Modules\ContestCore\Services\Sms;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * The SMS could not be sent (no provider configured, or provider failure).
 * Rendered as 503 with a French message.
 */
class SmsUnavailableException extends RuntimeException
{
    public function __construct(string $message = 'L\'envoi de SMS est momentanément indisponible. Réessayez plus tard.')
    {
        parent::__construct($message);
    }

    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 503);
    }
}
