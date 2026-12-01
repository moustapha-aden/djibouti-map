<?php

namespace App\Modules\Geography\Enums;

/**
 * Provenance and validation state of an administrative area.
 */
enum DataStatus: string
{
    /** Validated against an official source. */
    case Official = 'official';

    /** Loaded from an external GeoJSON file, not validated yet. */
    case Imported = 'imported';

    /** Created or edited manually, awaiting validation. */
    case Pending = 'pending';

    public function label(): string
    {
        return match ($this) {
            self::Official => 'Officielle',
            self::Imported => 'Importée',
            self::Pending => 'En attente de validation',
        };
    }
}
