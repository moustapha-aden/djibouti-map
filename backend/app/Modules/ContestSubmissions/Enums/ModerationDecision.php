<?php

namespace App\Modules\ContestSubmissions\Enums;

/** Decision of a moderator on one sending of a photo (final for that revision). */
enum ModerationDecision: string
{
    case Validated = 'validated';
    case CorrectionRequested = 'correction_requested';
    case Rejected = 'rejected';

    public function label(): string
    {
        return match ($this) {
            self::Validated => 'Validée',
            self::CorrectionRequested => 'Correction demandée',
            self::Rejected => 'Rejetée',
        };
    }

    /** Status of the photo after the decision. */
    public function status(): SubmissionStatus
    {
        return match ($this) {
            self::Validated => SubmissionStatus::Validated,
            self::CorrectionRequested => SubmissionStatus::CorrectionRequested,
            self::Rejected => SubmissionStatus::Rejected,
        };
    }
}
