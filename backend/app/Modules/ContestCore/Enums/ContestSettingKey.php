<?php

namespace App\Modules\ContestCore\Enums;

/**
 * Settings of the contest changed by an administrator. The default applies as long as no
 * value is stored in contest_settings.
 */
enum ContestSettingKey: string
{
    /** Distance (metres) allowed outside one's commune when taking a photo. */
    case GpsToleranceM = 'gps_tolerance_m';

    /** Maximum number of photos per participant. */
    case MaxPhotosPerParticipant = 'max_photos_per_participant';

    /** Jurors can score (and change their scores) while judging is open. */
    case JudgingOpen = 'judging_open';

    /** Version of the rules and of the rights assignment accepted at registration. */
    case RulesVersion = 'rules_version';

    /** Maximum number of members of a team (question Q3). */
    case MaxTeamMembers = 'max_team_members';

    /** Age of majority: younger participants need a parental consent (question Q13). */
    case MajorityAge = 'majority_age';

    /** Scores a validated photo needs before judging can be closed (question Q10). */
    case MinScoresPerPhoto = 'min_scores_per_photo';

    public function label(): string
    {
        return match ($this) {
            self::GpsToleranceM => 'Tolérance GPS (mètres)',
            self::MaxPhotosPerParticipant => 'Plafond de photos par participant',
            self::JudgingOpen => 'Notation ouverte',
            self::RulesVersion => 'Version du règlement',
            self::MaxTeamMembers => 'Membres maximum par équipe',
            self::MajorityAge => 'Âge de la majorité',
            self::MinScoresPerPhoto => 'Notes minimum par photo avant la clôture',
        };
    }

    public function default(): int|bool|string|null
    {
        return match ($this) {
            self::GpsToleranceM => 30,
            self::MaxPhotosPerParticipant => 5,
            self::JudgingOpen => false,
            self::RulesVersion => null,
            self::MaxTeamMembers => 5,
            self::MajorityAge => 18,
            self::MinScoresPerPhoto => 3,
        };
    }

    /**
     * Validation rules of the value.
     *
     * @return list<string>
     */
    public function rules(): array
    {
        return match ($this) {
            self::GpsToleranceM => ['integer', 'min:0', 'max:500'],
            self::MaxPhotosPerParticipant => ['integer', 'min:1', 'max:100'],
            self::JudgingOpen => ['boolean'],
            self::RulesVersion => ['nullable', 'string', 'max:50'],
            self::MaxTeamMembers => ['integer', 'min:1', 'max:20'],
            self::MajorityAge => ['integer', 'min:12', 'max:21'],
            self::MinScoresPerPhoto => ['integer', 'min:1', 'max:20'],
        };
    }

    /** Casts a validated input to the stored type. */
    public function cast(mixed $value): int|bool|string|null
    {
        return match ($this) {
            self::GpsToleranceM, self::MaxPhotosPerParticipant, self::MaxTeamMembers, self::MajorityAge, self::MinScoresPerPhoto => (int) $value,
            self::JudgingOpen => filter_var($value, FILTER_VALIDATE_BOOLEAN),
            self::RulesVersion => $value === null || $value === '' ? null : trim((string) $value),
        };
    }
}
