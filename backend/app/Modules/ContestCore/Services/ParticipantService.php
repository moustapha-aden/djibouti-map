<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Enums\GuardianConsentMethod;
use App\Modules\ContestCore\Enums\GuardianConsentStatus;
use App\Modules\ContestCore\Enums\OtpPurpose;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\Users\Enums\Permission;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Participant accounts: login by SMS code, registration, parental consent of minors.
 * The journal names a participant by pseudonym only (no name, no birth date).
 */
class ParticipantService
{
    /** Pseudonym characters: no 0/O, 1/I/L, to be read aloud without mistakes. */
    private const PSEUDONYM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    public function __construct(
        private readonly OtpService $otp,
        private readonly ContestSettings $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * Account of a phone number after a valid login code: an unknown number gets a new
     * participant account, which then goes to the registration form.
     *
     * @return array{user: User, created: bool}
     */
    public function accountForPhone(string $phone): array
    {
        $user = User::query()->where('phone', $phone)->first();

        if ($user !== null) {
            if ($user->role !== UserRole::Participant) {
                throw ValidationException::withMessages(['phone' => 'Ce numéro est celui d\'un compte du personnel : connectez-vous avec votre adresse e-mail.']);
            }
            if (! $user->is_active) {
                throw ValidationException::withMessages(['phone' => 'Ce compte est désactivé. Contactez l\'organisation du concours.']);
            }

            return ['user' => $user, 'created' => false];
        }

        $user = DB::transaction(function () use ($phone): User {
            $user = new User(['name' => 'Participant']);
            $user->forceFill(['phone' => $phone, 'role' => UserRole::Participant, 'is_active' => true])->save();
            $this->audit->record('created', 'user', $user->id, $user->auditLabel(), ['role' => UserRole::Participant->value, 'origin' => 'connexion SMS'], actor: $user);

            return $user;
        });

        return ['user' => $user, 'created' => true];
    }

    public function isMinor(Carbon $birthDate): bool
    {
        return $birthDate->age < $this->settings->majorityAge();
    }

    /**
     * Registers the participant. A minor gets the parental consent code sent to the parent.
     *
     * @param  array{first_name: string, last_name: string, birth_date: string, city_id: int, school_id?: int|null, guardian_phone?: string|null}  $data
     * @return array{participant: ContestParticipant, simulated_sms: array{to: string, code: string}|null}
     */
    public function register(User $user, array $data): array
    {
        if ($user->participant()->exists()) {
            throw new HttpException(409, 'Vous êtes déjà inscrit au concours.');
        }

        $minor = $this->isMinor(Carbon::parse($data['birth_date']));

        $participant = DB::transaction(function () use ($user, $data, $minor): ContestParticipant {
            $participant = new ContestParticipant;
            $participant->forceFill([
                'user_id' => $user->id,
                'first_name' => $data['first_name'],
                'last_name' => $data['last_name'],
                'birth_date' => $data['birth_date'],
                'city_id' => $data['city_id'],
                'school_id' => $data['school_id'] ?? null,
                'pseudonym' => $this->newPseudonym(),
                'rules_version' => $this->settings->rulesVersion(),
                'rules_accepted_at' => now(),
                'guardian_phone' => $minor ? $data['guardian_phone'] : null,
                'guardian_consent_status' => $minor ? GuardianConsentStatus::Pending : GuardianConsentStatus::NotRequired,
            ])->save();

            $user->forceFill(['name' => $participant->fullName()])->save();

            $this->audit->record('registered', 'contest_participant', $participant->id, $participant->journalLabel(), [
                'city_id' => $participant->city_id,
                'school_id' => $participant->school_id,
                'minor' => $minor,
                'rules_version' => $participant->rules_version,
            ], actor: $user);

            return $participant;
        });

        $simulated = $minor ? $this->otp->send((string) $participant->guardian_phone, OtpPurpose::GuardianConsent, $user) : null;

        return ['participant' => $participant, 'simulated_sms' => $simulated];
    }

    /**
     * Sends the parent a new consent code.
     *
     * @return array{to: string, code: string}|null
     */
    public function resendGuardianCode(ContestParticipant $participant): ?array
    {
        $this->ensurePending($participant);

        return $this->otp->send((string) $participant->guardian_phone, OtpPurpose::GuardianConsent, $participant->user);
    }

    /** The young participant types the code received by the parent. */
    public function verifyGuardianCode(ContestParticipant $participant, string $code): ContestParticipant
    {
        $this->ensurePending($participant);
        $this->otp->verify((string) $participant->guardian_phone, OtpPurpose::GuardianConsent, $code, $participant->user);

        return $this->approve($participant, GuardianConsentMethod::Sms, $participant->user);
    }

    /**
     * Consent checked by the referent of the participant's school, or by an administrator.
     */
    public function approveManually(ContestParticipant $participant, User $actor): ContestParticipant
    {
        $this->ensurePending($participant);

        if ($actor->hasPermission(Permission::ContestAdminister)) {
            return $this->approve($participant, GuardianConsentMethod::Admin, $actor);
        }
        if ($actor->school_id === null || $actor->school_id !== $participant->school_id) {
            throw new HttpException(403, 'Ce participant n\'est pas inscrit dans votre établissement.');
        }

        return $this->approve($participant, GuardianConsentMethod::Referent, $actor);
    }

    private function approve(ContestParticipant $participant, GuardianConsentMethod $method, User $actor): ContestParticipant
    {
        return DB::transaction(function () use ($participant, $method, $actor): ContestParticipant {
            $participant->forceFill([
                'guardian_consent_status' => GuardianConsentStatus::Approved,
                'guardian_consent_method' => $method,
                'guardian_consent_by' => $method === GuardianConsentMethod::Sms ? null : $actor->id,
                'guardian_consent_at' => now(),
            ])->save();

            $this->audit->record('guardian_consent_approved', 'contest_participant', $participant->id, $participant->journalLabel(), [
                'method' => $method->value,
            ], actor: $actor);

            return $participant;
        });
    }

    private function ensurePending(ContestParticipant $participant): void
    {
        if ($participant->guardian_consent_status !== GuardianConsentStatus::Pending) {
            throw new HttpException(409, 'Aucune autorisation parentale n\'est en attente pour ce participant.');
        }
    }

    private function newPseudonym(): string
    {
        do {
            $suffix = '';
            for ($i = 0; $i < 6; $i++) {
                $suffix .= self::PSEUDONYM_ALPHABET[random_int(0, strlen(self::PSEUDONYM_ALPHABET) - 1)];
            }
            $pseudonym = "P-{$suffix}";
        } while (ContestParticipant::query()->where('pseudonym', $pseudonym)->exists());

        return $pseudonym;
    }
}
