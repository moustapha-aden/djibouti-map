<?php

namespace App\Modules\ContestSubmissions\Enums;

/** Heritage categories (question Q7, default list). Same identifiers as frontend config/contest.ts. */
enum SubmissionCategory: string
{
    case Monuments = 'monuments';
    case Places = 'places';
    case Crafts = 'crafts';
    case Festivities = 'festivities';
    case OralMemory = 'oral-memory';
    case PlaceNames = 'place-names';

    public function label(): string
    {
        return match ($this) {
            self::Monuments => 'Monuments',
            self::Places => 'Lieux de vie',
            self::Crafts => 'Savoir-faire',
            self::Festivities => 'Fêtes',
            self::OralMemory => 'Mémoire orale',
            self::PlaceNames => 'Noms de lieux',
        };
    }
}
