<?php

namespace App\Modules\ContestTerritory\Rules;

use App\Modules\Geography\Services\GeometryValidator;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * GeoJSON polygon of a contest zone: topologically valid (PostGIS) and located in Djibouti
 * (same checks as the administrative areas). A sector is a single Polygon; an excluded zone
 * may have several pieces (MultiPolygon).
 */
class ValidZoneGeometry implements ValidationRule
{
    public function __construct(private readonly bool $singlePolygon) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ($this->singlePolygon && is_array($value) && ($value['type'] ?? null) === 'MultiPolygon') {
            $fail('Un secteur est un seul polygone d\'un seul tenant : tracez un contour unique.');

            return;
        }

        foreach (app(GeometryValidator::class)->validate($value) as $message) {
            $fail($message);
        }
    }
}
