<?php

namespace App\Modules\ContestCore\Models;

use App\Models\User;
use App\Modules\ContestCore\Enums\GuardianConsentMethod;
use App\Modules\ContestCore\Enums\GuardianConsentStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use Database\Factories\ContestParticipantFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * Registration of a participant. The pseudonym (P-XXXXXX) is the only identity shown to the
 * moderators; jurors see nothing about the author.
 *
 * @property int $id
 * @property int $user_id
 * @property string $first_name
 * @property string $last_name
 * @property Carbon $birth_date
 * @property int $city_id
 * @property int|null $school_id
 * @property string $pseudonym
 * @property string $rules_version
 * @property Carbon $rules_accepted_at
 * @property string|null $guardian_phone
 * @property GuardianConsentStatus $guardian_consent_status
 * @property GuardianConsentMethod|null $guardian_consent_method
 * @property int|null $guardian_consent_by
 * @property Carbon|null $guardian_consent_at
 */
#[UseFactory(ContestParticipantFactory::class)]
class ContestParticipant extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'birth_date' => 'date',
            'rules_accepted_at' => 'datetime',
            'guardian_consent_status' => GuardianConsentStatus::class,
            'guardian_consent_method' => GuardianConsentMethod::class,
            'guardian_consent_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<ContestCity, $this> */
    public function city(): BelongsTo
    {
        return $this->belongsTo(ContestCity::class, 'city_id');
    }

    /** @return BelongsTo<ContestSchool, $this> */
    public function school(): BelongsTo
    {
        return $this->belongsTo(ContestSchool::class, 'school_id');
    }

    /** @return HasOne<ContestTeamMember, $this> */
    public function membership(): HasOne
    {
        return $this->hasOne(ContestTeamMember::class, 'participant_id');
    }

    /** @return HasOne<ContestReservation, $this> */
    public function reservation(): HasOne
    {
        return $this->hasOne(ContestReservation::class, 'participant_id');
    }

    public function isMinor(): bool
    {
        return $this->guardian_consent_status !== GuardianConsentStatus::NotRequired;
    }

    public function fullName(): string
    {
        return trim("{$this->first_name} {$this->last_name}");
    }

    /** Journal label: the pseudonym only (no name, no phone). */
    public function journalLabel(): string
    {
        return $this->pseudonym;
    }

    /** @return HasMany<Submission, $this> */
    public function submissions(): HasMany
    {
        return $this->hasMany(Submission::class, 'participant_id');
    }
}
