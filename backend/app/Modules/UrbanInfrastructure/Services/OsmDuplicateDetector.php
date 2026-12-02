<?php

namespace App\Modules\UrbanInfrastructure\Services;

use Normalizer;

/**
 * Detects OpenStreetMap features mapped twice (e.g. a point AND the building outline).
 *
 * 1. Merge (strict): same category, same normalised name, distance < 50 m, and
 *    exactly one point (node) + one outline (way or relation) → the point is dropped,
 *    the outline is kept.
 * 2. Review: any other pair with the same category and name within 150 m (two points,
 *    two outlines, or a point and an outline between 50 and 150 m) is KEPT and flagged
 *    for manual review. Two points or two outlines are never merged automatically.
 *
 * Unnamed features are never compared: a name is the only evidence of identity.
 */
final class OsmDuplicateDetector
{
    public const MERGE_DISTANCE_METERS = 50;

    public const REVIEW_DISTANCE_METERS = 150;

    /**
     * @template TRow of array{external_ref: string, category: string, name: string|null, longitude: float, latitude: float}
     *
     * @param  list<TRow>  $rows
     * @return array{
     *     rows: list<TRow>,
     *     removed: list<array{removed: string, kept: string, name: string, category: string, distance: int}>,
     *     review: list<array{refs: array{string, string}, name: string, category: string, distance: int, reason: string}>
     * }
     */
    public function process(array $rows): array
    {
        $removed = [];
        $removedRefs = [];

        // Pass 1: point + outline within 50 m → keep the outline.
        foreach ($this->candidatePairs($rows) as [$a, $b, $distance]) {
            $point = $this->isPoint($a) && ! $this->isPoint($b) ? $a : ($this->isPoint($b) && ! $this->isPoint($a) ? $b : null);
            if ($point === null || $distance >= self::MERGE_DISTANCE_METERS || isset($removedRefs[$point['external_ref']])) {
                continue;
            }
            $outline = $point === $a ? $b : $a;
            $removedRefs[$point['external_ref']] = true;
            $removed[] = [
                'removed' => $point['external_ref'],
                'kept' => $outline['external_ref'],
                'name' => (string) $outline['name'],
                'category' => $outline['category'],
                'distance' => (int) round($distance),
            ];
        }

        $kept = array_values(array_filter($rows, fn (array $row): bool => ! isset($removedRefs[$row['external_ref']])));

        // Pass 2: remaining look-alikes are kept and flagged.
        $review = [];
        foreach ($this->candidatePairs($kept) as [$a, $b, $distance]) {
            $review[] = [
                'refs' => [$a['external_ref'], $b['external_ref']],
                'name' => (string) $a['name'],
                'category' => $a['category'],
                'distance' => (int) round($distance),
                'reason' => match (true) {
                    $this->isPoint($a) && $this->isPoint($b) => 'deux points',
                    ! $this->isPoint($a) && ! $this->isPoint($b) => 'deux contours',
                    default => 'point et contour à plus de '.self::MERGE_DISTANCE_METERS.' m',
                },
            ];
        }

        return ['rows' => $kept, 'removed' => $removed, 'review' => $review];
    }

    public static function normalizeName(?string $name): ?string
    {
        if ($name === null || trim($name) === '') {
            return null;
        }

        $normalized = Normalizer::normalize($name, Normalizer::FORM_C) ?: $name;

        return mb_strtolower(trim((string) preg_replace('/\s+/u', ' ', $normalized)));
    }

    /**
     * Geodesic distance in metres (haversine).
     *
     * @param  array{longitude: float, latitude: float}  $a
     * @param  array{longitude: float, latitude: float}  $b
     */
    public static function distanceMeters(array $a, array $b): float
    {
        $toRadians = M_PI / 180;
        $dLat = ($b['latitude'] - $a['latitude']) * $toRadians;
        $dLon = ($b['longitude'] - $a['longitude']) * $toRadians;
        $h = sin($dLat / 2) ** 2 + cos($a['latitude'] * $toRadians) * cos($b['latitude'] * $toRadians) * sin($dLon / 2) ** 2;

        return 2 * 6371008.8 * asin(min(1.0, sqrt($h)));
    }

    /**
     * Same category, same normalised (non-empty) name, closer than the review distance.
     *
     * @param  list<array<string, mixed>>  $rows
     * @return \Generator<int, array{array<string, mixed>, array<string, mixed>, float}>
     */
    private function candidatePairs(array $rows): \Generator
    {
        $groups = [];
        foreach ($rows as $row) {
            $name = self::normalizeName($row['name']);
            if ($name !== null) {
                $groups["{$row['category']}|{$name}"][] = $row;
            }
        }

        foreach ($groups as $group) {
            $count = count($group);
            for ($i = 0; $i < $count; $i++) {
                for ($j = $i + 1; $j < $count; $j++) {
                    $distance = self::distanceMeters($group[$i], $group[$j]);
                    if ($distance < self::REVIEW_DISTANCE_METERS) {
                        yield [$group[$i], $group[$j], $distance];
                    }
                }
            }
        }
    }

    /**
     * @param  array{external_ref: string}  $row
     */
    private function isPoint(array $row): bool
    {
        return str_starts_with($row['external_ref'], 'osm:node/');
    }
}
