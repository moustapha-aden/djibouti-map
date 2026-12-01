<?php

namespace Tests\Concerns;

/**
 * Synthetic GeoJSON geometries for tests only (never real administrative boundaries).
 */
trait GeometryFixtures
{
    /**
     * @return array{type: string, coordinates: array<int, mixed>}
     */
    protected function square(float $lng = 43.14, float $lat = 11.58, float $size = 0.01): array
    {
        return [
            'type' => 'Polygon',
            'coordinates' => [[
                [$lng, $lat], [$lng + $size, $lat], [$lng + $size, $lat + $size], [$lng, $lat + $size], [$lng, $lat],
            ]],
        ];
    }

    /**
     * @return array{type: string, coordinates: array<int, mixed>}
     */
    protected function multiSquare(float $lng = 43.14, float $lat = 11.58, float $size = 0.01): array
    {
        return ['type' => 'MultiPolygon', 'coordinates' => [$this->square($lng, $lat, $size)['coordinates']]];
    }

    /**
     * Self-intersecting "bow-tie" polygon: invalid topology.
     *
     * @return array{type: string, coordinates: array<int, mixed>}
     */
    protected function bowTie(): array
    {
        return [
            'type' => 'Polygon',
            'coordinates' => [[[43.10, 11.50], [43.20, 11.60], [43.20, 11.50], [43.10, 11.60], [43.10, 11.50]]],
        ];
    }
}
