<?php

namespace App\Modules\UrbanInfrastructure\Services;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Services\GeometryValidator;
use App\Modules\UrbanInfrastructure\Models\Facility;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Imports public facilities from OpenStreetMap (Overpass API).
 *
 * - Idempotent: features are matched on external_ref ("osm:node/123").
 * - Only facilities still marked "imported" are updated: official data and
 *   manual edits ("pending") are never overwritten.
 * - Dry-run computes the report without writing anything.
 */
final class OsmFacilityImporter
{
    /** @var list<string> */
    public const DEFAULT_ENDPOINTS = [
        'https://overpass-api.de/api/interpreter',
        'https://overpass.kumi.systems/api/interpreter',
        'https://overpass.private.coffee/api/interpreter',
    ];

    public function __construct(
        private readonly OsmTagMapper $mapper,
        private readonly FacilityService $facilities,
    ) {}

    /**
     * Fetches the raw Overpass elements, trying each endpoint in turn.
     *
     * @param  list<string>  $endpoints
     * @return list<array<string, mixed>>
     *
     * @throws RuntimeException when every endpoint fails.
     */
    public function fetch(array $endpoints = self::DEFAULT_ENDPOINTS): array
    {
        $failures = [];

        foreach ($endpoints as $endpoint) {
            try {
                $response = Http::timeout(200)
                    ->withUserAgent('DjiboutiMap/0.1 (facility import)')
                    ->retry(2, 5000, throw: false)
                    ->asForm()
                    ->post($endpoint, ['data' => OsmTagMapper::overpassQuery()])
                    ->throw();

                $elements = $response->json('elements');
                if (is_array($elements)) {
                    return $elements;
                }
                $failures[] = "{$endpoint} : réponse inattendue";
            } catch (ConnectionException|RequestException $exception) {
                $failures[] = "{$endpoint} : ".mb_substr($exception->getMessage(), 0, 120);
            }
        }

        throw new RuntimeException("Aucun serveur Overpass n'a répondu :\n- ".implode("\n- ", $failures));
    }

    /**
     * @param  list<array<string, mixed>>  $elements
     * @return array{received: int, unmapped: int, outside: int, created: int, updated: int, protected: int, unchanged: int, by_category: array<string, int>}
     */
    public function import(array $elements, bool $dryRun = false): array
    {
        $report = ['received' => count($elements), 'unmapped' => 0, 'outside' => 0, 'created' => 0, 'updated' => 0, 'protected' => 0, 'unchanged' => 0, 'by_category' => []];
        $source = 'OpenStreetMap contributors (ODbL), Overpass API, '.now()->toDateString();
        $existing = Facility::query()->whereNotNull('external_ref')->get(['id', 'external_ref', 'data_status'])->keyBy('external_ref');

        $rows = [];
        foreach ($elements as $element) {
            $row = $this->toRow($element);
            if ($row === null) {
                $report['unmapped']++;

                continue;
            }
            if (! $this->isInsideDjibouti($row['longitude'], $row['latitude'])) {
                $report['outside']++;

                continue;
            }
            $report['by_category'][$row['category']] = ($report['by_category'][$row['category']] ?? 0) + 1;
            $rows[] = $row;
        }

        $write = function () use ($rows, $existing, $source, $dryRun, &$report): void {
            foreach ($rows as $row) {
                $attributes = [...$row, 'data_status' => DataStatus::Imported->value, 'source' => $source];
                $current = $existing[$row['external_ref']] ?? null;

                if ($current === null) {
                    $report['created']++;
                    if (! $dryRun) {
                        $this->facilities->create($attributes);
                    }
                } elseif ($current->data_status !== DataStatus::Imported) {
                    $report['protected']++; // official or manually edited: kept as is
                } else {
                    $report['updated']++;
                    if (! $dryRun) {
                        $this->facilities->update($current, $attributes);
                    }
                }
            }
        };

        $dryRun ? $write() : DB::transaction($write);
        ksort($report['by_category']);

        return $report;
    }

    /**
     * @param  array<string, mixed>  $element
     * @return array{name: string|null, category: string, subcategory: string, address: string|null, longitude: float, latitude: float, external_ref: string, metadata: array<string, string>|null}|null
     */
    private function toRow(array $element): ?array
    {
        $tags = is_array($element['tags'] ?? null) ? $element['tags'] : [];
        $mapping = $this->mapper->map($tags);
        $latitude = $element['lat'] ?? $element['center']['lat'] ?? null;
        $longitude = $element['lon'] ?? $element['center']['lon'] ?? null;

        if ($mapping === null || ! is_numeric($latitude) || ! is_numeric($longitude) || ! isset($element['type'], $element['id'])) {
            return null;
        }

        $address = trim(implode(' ', array_filter([$tags['addr:housenumber'] ?? null, $tags['addr:street'] ?? null]))
            .(isset($tags['addr:city']) ? ', '.$tags['addr:city'] : ''), ', ');
        $metadata = array_map(
            fn (mixed $value): string => mb_substr((string) $value, 0, 500),
            array_intersect_key($tags, array_flip(OsmTagMapper::METADATA_TAGS)),
        );
        $name = $tags['name:fr'] ?? $tags['name'] ?? null;

        return [
            'name' => $name === null ? null : mb_substr($name, 0, 200),
            'category' => $mapping['category']->value,
            'subcategory' => $mapping['subcategory'],
            'address' => $address === '' ? null : mb_substr($address, 0, 255),
            'longitude' => (float) $longitude,
            'latitude' => (float) $latitude,
            'external_ref' => "osm:{$element['type']}/{$element['id']}",
            'metadata' => $metadata === [] ? null : $metadata,
        ];
    }

    private function isInsideDjibouti(float $longitude, float $latitude): bool
    {
        [$west, $south, $east, $north] = GeometryValidator::DJIBOUTI_ENVELOPE;

        return $longitude >= $west && $longitude <= $east && $latitude >= $south && $latitude <= $north;
    }
}
