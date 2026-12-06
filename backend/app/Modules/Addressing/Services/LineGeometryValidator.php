<?php

namespace App\Modules\Addressing\Services;

use App\Modules\Geography\Services\GeometryValidator;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Street geometry check before saving: LineString or MultiLineString, WGS 84,
 * topologically valid (PostGIS) and inside the Djibouti envelope.
 */
class LineGeometryValidator
{
    public const ALLOWED_TYPES = ['LineString', 'MultiLineString'];

    /**
     * @return list<string> Validation errors, empty when the geometry is valid.
     */
    public function validate(mixed $geometry): array
    {
        if (! is_array($geometry) || ! isset($geometry['type'], $geometry['coordinates'])) {
            return ['La géométrie doit être un objet GeoJSON contenant « type » et « coordinates ».'];
        }
        if (! in_array($geometry['type'], self::ALLOWED_TYPES, true)) {
            return ['Type de géométrie non accepté : LineString ou MultiLineString attendu pour une rue.'];
        }
        $crs = $geometry['crs']['properties']['name'] ?? null;
        if ($crs !== null && ! str_contains((string) $crs, '4326') && ! str_contains((string) $crs, 'CRS84')) {
            return ['Système de coordonnées non accepté : WGS 84 (EPSG:4326) attendu.'];
        }
        if (! $this->wellFormed($geometry['type'], $geometry['coordinates'])) {
            return ['Coordonnées mal formées : chaque tronçon doit contenir au moins 2 positions [longitude, latitude].'];
        }

        [$west, $south, $east, $north] = GeometryValidator::DJIBOUTI_ENVELOPE;
        try {
            $checks = DB::transaction(fn (): ?object => DB::selectOne(
                'WITH input AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON(?), 4326) AS geom)
                 SELECT ST_IsEmpty(geom) AS is_empty, ST_IsValid(geom) AS is_valid,
                        ST_Within(geom, ST_MakeEnvelope(?, ?, ?, ?, 4326)) AS within_envelope
                 FROM input',
                [json_encode($geometry, JSON_THROW_ON_ERROR), $west, $south, $east, $north],
            ));
        } catch (QueryException) {
            return ['GeoJSON illisible : les coordonnées ne forment pas une ligne valide.'];
        }

        $errors = [];
        if ($checks === null || $checks->is_empty) {
            $errors[] = 'La géométrie est vide.';
        } elseif (! $checks->is_valid) {
            $errors[] = 'Géométrie invalide (topologie).';
        } elseif (! $checks->within_envelope) {
            $errors[] = "La rue sort de l'emprise de Djibouti : vérifiez l'ordre longitude/latitude (WGS 84 attendu).";
        }

        return $errors;
    }

    private function wellFormed(string $type, mixed $coordinates): bool
    {
        $isPosition = fn (mixed $position): bool => is_array($position) && array_is_list($position)
            && count($position) >= 2 && count($position) <= 4
            && array_reduce($position, fn (bool $valid, mixed $value): bool => $valid && (is_int($value) || is_float($value)), true);
        $isLine = fn (mixed $line): bool => is_array($line) && count($line) >= 2
            && array_reduce($line, fn (bool $valid, mixed $position): bool => $valid && $isPosition($position), true);

        if (! is_array($coordinates) || $coordinates === []) {
            return false;
        }

        return $type === 'LineString'
            ? $isLine($coordinates)
            : array_reduce($coordinates, fn (bool $valid, mixed $line): bool => $valid && $isLine($line), true);
    }
}
