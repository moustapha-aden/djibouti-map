<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\ContestCore\Enums\OtpPurpose;
use App\Modules\ContestCore\Models\ContestOtpChallenge;
use App\Modules\ContestCore\Services\Sms\SmsSender;
use App\Modules\ContestCore\Services\Sms\SmsUnavailableException;
use App\Modules\ContestCore\Support\PhoneNumber;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * One-time SMS codes (6 digits, 5 minutes, 5 attempts, single use). Only a keyed hash of the
 * code is stored. In simulation the code is returned so the interface can show it on screen.
 */
class OtpService
{
    public const TTL_MINUTES = 5;

    public const MAX_ATTEMPTS = 5;

    public function __construct(private readonly SmsSender $sms) {}

    /**
     * Sends a new code; any previous unused code for the same phone and purpose stops working.
     *
     * @return array{to: string, code: string}|null The simulated SMS, or null when a real SMS left.
     *
     * @throws SmsUnavailableException
     */
    public function send(string $phone, OtpPurpose $purpose, ?User $user = null): ?array
    {
        $code = str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);

        // The SMS is sent inside the transaction: if it fails, no code is left behind.
        DB::transaction(function () use ($phone, $purpose, $user, $code): void {
            $this->pending($phone, $purpose, $user)->update(['consumed_at' => now()]);

            ContestOtpChallenge::query()->create([
                'phone' => $phone,
                'purpose' => $purpose,
                'user_id' => $user?->id,
                'code_hash' => $this->hash($phone, $code),
                'expires_at' => now()->addMinutes(self::TTL_MINUTES),
            ]);

            $this->sms->send($phone, $purpose->message($code));
        });

        return $this->sms->isSimulated() ? ['to' => PhoneNumber::mask($phone), 'code' => $code] : null;
    }

    /**
     * Checks a code and uses it up.
     *
     * @throws ValidationException on the "code" field when the code is wrong, expired or used up.
     */
    public function verify(string $phone, OtpPurpose $purpose, string $code, ?User $user = null): void
    {
        // The failed attempt must be saved: the error is thrown after the transaction.
        $problem = DB::transaction(function () use ($phone, $purpose, $code, $user): ?string {
            $challenge = $this->pending($phone, $purpose, $user)->latest('id')->lockForUpdate()->first();

            if ($challenge === null || $challenge->expires_at->isPast()) {
                return 'Ce code a expiré ou n\'est plus valable. Demandez un nouveau code.';
            }
            if ($challenge->attempts >= self::MAX_ATTEMPTS) {
                return 'Trop d\'essais avec ce code. Demandez un nouveau code.';
            }
            if (! hash_equals($challenge->code_hash, $this->hash($phone, $code))) {
                $challenge->increment('attempts');
                $left = self::MAX_ATTEMPTS - $challenge->attempts;

                return $left > 0
                    ? "Code incorrect. Il vous reste {$left} essai(s)."
                    : 'Code incorrect. Demandez un nouveau code.';
            }

            $challenge->forceFill(['consumed_at' => now()])->save();

            return null;
        });

        if ($problem !== null) {
            throw ValidationException::withMessages(['code' => $problem]);
        }
    }

    /**
     * @return Builder<ContestOtpChallenge>
     */
    private function pending(string $phone, OtpPurpose $purpose, ?User $user): Builder
    {
        return ContestOtpChallenge::query()
            ->where('phone', $phone)
            ->where('purpose', $purpose->value)
            ->when($user !== null, fn ($query) => $query->where('user_id', $user?->id))
            ->whereNull('consumed_at');
    }

    /** Keyed with the application key and the phone: the hash alone reveals nothing. */
    private function hash(string $phone, string $code): string
    {
        return hash_hmac('sha256', $phone.'|'.$code, (string) config('app.key'));
    }
}
