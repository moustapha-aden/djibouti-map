<?php

namespace App\Modules\Addressing\Enums;

enum StreetStatus: string
{
    /** Name proposed (field survey, usage), not yet decided by the commune. */
    case Proposed = 'proposed';

    /** Name validated by the commune; `source` cites the decision. Reserved to administrators. */
    case Validated = 'validated';

    public function label(): string
    {
        return match ($this) {
            self::Proposed => 'Proposée',
            self::Validated => 'Validée par la commune',
        };
    }
}
