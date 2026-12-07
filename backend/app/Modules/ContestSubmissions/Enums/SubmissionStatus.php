<?php

namespace App\Modules\ContestSubmissions\Enums;

/** Status of a photo, as the participant sees it ("waiting for network" exists only on the phone). */
enum SubmissionStatus: string
{
    /** Automatic check at reception failed (outside the commune, excluded zone, cap, no reservation). */
    case Refused = 'refused';
    case Submitted = 'submitted';
    case Validated = 'validated';
    case CorrectionRequested = 'correction_requested';
    case Rejected = 'rejected';
    case Withdrawn = 'withdrawn';

    public function label(): string
    {
        return match ($this) {
            self::Refused => 'Refusée',
            self::Submitted => 'En modération',
            self::Validated => 'Validée',
            self::CorrectionRequested => 'À corriger',
            self::Rejected => 'Rejetée',
            self::Withdrawn => 'Retirée du concours',
        };
    }

    /** Counted in the cap of photos per participant: every status except "refused" (question Q5). */
    public function countsInCap(): bool
    {
        return $this !== self::Refused;
    }

    /**
     * @return list<string>
     */
    public static function countedInCap(): array
    {
        return array_values(array_map(fn (self $status): string => $status->value, array_filter(self::cases(), fn (self $status): bool => $status->countsInCap())));
    }
}
