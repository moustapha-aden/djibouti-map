<?php

namespace App\Modules\ContestCore\Services\Sms;

/**
 * Sends the contest's text messages (login codes, parental consent codes). The real
 * provider (Djibouti Telecom or an international gateway) will be one more implementation:
 * nothing else changes.
 */
interface SmsSender
{
    /**
     * @param  string  $phone  E.164 number, e.g. +25377123456 (see PhoneNumber::normalize()).
     *
     * @throws SmsUnavailableException when the message cannot be sent.
     */
    public function send(string $phone, string $message): void;

    /**
     * True when no SMS really leaves: the API then returns the code so that the interface
     * can show it at the top of the screen. Never true in production (see SmsDriver).
     */
    public function isSimulated(): bool;
}
