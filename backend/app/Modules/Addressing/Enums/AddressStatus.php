<?php

namespace App\Modules\Addressing\Enums;

enum AddressStatus: string
{
    /** Surveyed in the field, awaiting a manager. */
    case Proposed = 'proposed';

    /** Checked by a manager: published on the public map. */
    case Validated = 'validated';

    /** Refused by a manager (with a reason); the agent can correct and resubmit it. */
    case Rejected = 'rejected';

    public function label(): string
    {
        return match ($this) {
            self::Proposed => 'Proposée',
            self::Validated => 'Validée',
            self::Rejected => 'Rejetée',
        };
    }
}
