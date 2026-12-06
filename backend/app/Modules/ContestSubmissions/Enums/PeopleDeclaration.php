<?php

namespace App\Modules\ContestSubmissions\Enums;

/** Declaration about recognisable people on the photo (question Q8, default wording). */
enum PeopleDeclaration: string
{
    case None = 'none';
    case Consent = 'consent';

    public function label(): string
    {
        return match ($this) {
            self::None => 'Aucune personne reconnaissable',
            self::Consent => 'Les personnes reconnaissables ont donné leur accord',
        };
    }
}
