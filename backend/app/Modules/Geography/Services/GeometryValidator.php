<?php

namespace App\Modules\Geography\Services;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Validates GeoJSON geometries with PostGIS before they are stored.
 */
final class GeometryValidator
{
    /** @var list<string> */
    public const ALLOWED_TYPES = ['Polygon', 'MultiPolygon'];

    /**
     * Generous envelope around Djibouti (west, south, east, north), WGS 84.
     * Sanity check only — it is NOT a boundary: it rejects swapped longitude/latitude
     * and coordinates expressed in another reference system.
     *
     * @var array{float, float, float, float}
     */
    public const DJIBOUTI_ENVELOPE = [41.5, 10.7, 43.7, 12.9];

    /** @var list<string> */
    private const WGS84_CRS_NAMES = [
        'EPSG:4326',
        'urn:ogc:def:crs:EPSG::4326',
        'urn:ogc:def:crs:OGC:1.3:CRS84',
        'urn:ogc:def:crs:OGC::CRS84',
    ];

    /**
     * @return list<string> Validation errors, empty when the geometry is valid.
     */
    public function validate(mixed $geometry): array
    {
        if (! is_array($geometry) || ! isset($geometry['type'], $geometry['coordinates'])) {
            return ['La géométrie doit être un objet GeoJSON contenant « type » et « coordinates ».'];
        }

        if (! in_array($geometry['type'], self::ALLOWED_TYPES, true)) {
            return ["Type de géométrie non accepté ({$this->describe($geometry['type'])}) : Polygon ou MultiPolygon attendu."];
        }

        $crs = $geometry['crs']['properties']['name'] ?? null;
        if ($crs !== null && ! in_array($crs, self::WGS84_CRS_NAMES, true)) {
            return ["Système de coordonnées non accepté ({$this->describe($crs)}) : WGS 84 (EPSG:4326) attendu."];
        }

        if (! $this->hasWellFormedCoordinates($geometry['type'], $geometry['coordinates'])) {
            return ['Coordonnées mal formées : chaque position doit contenir une longitude et une latitude numériques, et chaque anneau au moins 4 positions.'];
        }

        $checks = $this->spatialChecks($geometry);
        if ($checks === null) {
            return ['GeoJSON illisible : les coordonnées ne forment pas une géométrie valide.'];
        }

        if ($checks->is_empty) {
            return ['La géométrie est vide.'];
        }

        $errors = [];
        if (! $checks->is_valid) {
            $errors[] = "Géométrie invalide (topologie) : {$checks->reason}.";
        }
        if (! $checks->within_envelope) {
            $errors[] = "La géométrie sort de l'emprise de Djibouti : vérifiez l'ordre longitude/latitude et le système de coordonnées (WGS 84 attendu).";
        }

        return $errors;
    }

    /**
     * Structure check before PostGIS: nested arrays of numeric positions
     * ([lng, lat] or [lng, lat, z]), rings of at least 4 positions.
     */
    private function hasWellFormedCoordinates(string $type, mixed $coordinates): bool
    {
        $isPosition = fn (mixed $position): bool => is_array($position)
            && array_is_list($position)
            && count($position) >= 2 && count($position) <= 4
            && array_reduce($position, fn (bool $valid, mixed $value): bool => $valid && (is_int($value) || is_float($value)), true);
        $isRing = fn (mixed $ring): bool => is_array($ring) && count($ring) >= 4
            && array_reduce($ring, fn (bool $valid, mixed $position): bool => $valid && $isPosition($position), true);
        $isPolygon = fn (mixed $rings): bool => is_array($rings) && $rings !== []
            && array_reduce($rings, fn (bool $valid, mixed $ring): bool => $valid && $isRing($ring), true);

        if (! is_array($coordinates) || $coordinates === []) {
            return false;
        }

        return $type === 'Polygon'
            ? $isPolygon($coordinates)
            : array_reduce($coordinates, fn (bool $valid, mixed $polygon): bool => $valid && $isPolygon($polygon), true);
    }

    /**
     * @param  array<string, mixed>  $geometry
     */
    private function spatialChecks(array $geometry): ?object
    {
        [$west, $south, $east, $north] = self::DJIBOUTI_ENVELOPE;

        try {
            // Nested transaction = savepoint: a PostGIS parsing error must not abort an outer transaction.
            return DB::transaction(fn (): ?object => DB::selectOne(
                'WITH input AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON(?), 4326) AS geom)
                 SELECT ST_IsEmpty(geom) AS is_empty,
                        ST_IsValid(geom) AS is_valid,
                        ST_IsValidReason(geom) AS reason,
                        ST_Within(geom, ST_MakeEnvelope(?, ?, ?, ?, 4326)) AS within_envelope
                 FROM input',
                [json_encode($geometry, JSON_THROW_ON_ERROR), $west, $south, $east, $north],
            ));
        } catch (QueryException) {
            return null;
        }
    }

    private function describe(mixed $value): string
    {
        return is_scalar($value) ? (string) $value : get_debug_type($value);
    }
}
