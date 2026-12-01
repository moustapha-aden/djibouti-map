<?php

namespace App\Modules\Geography\Rules;

use App\Modules\Geography\Services\GeometryValidator;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * GeoJSON Polygon/MultiPolygon, topologically valid (PostGIS), located in Djibouti.
 */
class ValidGeometry implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        foreach (app(GeometryValidator::class)->validate($value) as $message) {
            $fail($message);
        }
    }
}
