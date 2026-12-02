<?php

namespace App\Modules\UrbanInfrastructure\Services;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Services\GeometryValidator;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\UrbanInfrastructure\Models\Facility;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use RuntimeException;

/**
 * Imports public facilities from OpenStreetMap (Overpass API).
 *
 * - Idempotent: features are matched on external_ref ("osm:node/123").
 * - Only facilities still marked "imported" are updated: official data and
 *   manual edits ("pending") are never overwritten.
 * - Duplicates (a point and the outline of the same place) are merged by
 *   OsmDuplicateDetector; ambiguous look-alikes are kept and flagged for review.
 * - Traceability: OSM type, id and original name, import and snapshot dates.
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
        private readonly OsmDuplicateDetector $duplicates,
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
     * @param  list<array<string, mixed>>  $elements  Raw Overpass elements.
     * @param  string|null  $snapshotDate  When the Overpass snapshot was taken (traceability).
     * @return array{
     *     received: int, unmapped: int, outside: int, invalid: list<array{ref: string, errors: list<string>}>,
     *     removed: list<array{removed: string, kept: string, name: string, category: string, distance: int}>,
     *     review: list<array{refs: array{string, string}, name: string, category: string, distance: int, reason: string}>,
     *     final: int, unnamed: int, created: int, updated: int, protected: int, by_category: array<string, int>,
     *     rows: list<array<string, mixed>>
     * }
     */
    public function import(array $elements, bool $dryRun = false, ?string $snapshotDate = null): array
    {
        $importDate = now()->toDateString();
        $source = "OpenStreetMap contributors (ODbL), Overpass API, {$importDate}";
        $report = [
            'received' => count($elements), 'unmapped' => 0, 'outside' => 0, 'invalid' => [],
            'removed' => [], 'review' => [], 'final' => 0, 'unnamed' => 0,
            'created' => 0, 'updated' => 0, 'protected' => 0, 'by_category' => [], 'rows' => [],
        ];
        $existing = Facility::query()->whereNotNull('external_ref')->get(['id', 'external_ref', 'data_status'])->keyBy('external_ref');

        $candidates = [];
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
            $errors = $this->validationErrors($row);
            if ($errors !== []) {
                $report['invalid'][] = ['ref' => $row['external_ref'], 'errors' => $errors];

                continue;
            }
            $candidates[] = $row;
        }

        $deduplicated = $this->duplicates->process($candidates);
        $report['removed'] = $deduplicated['removed'];
        $report['review'] = $deduplicated['review'];

        $reviewNotes = [];
        foreach ($deduplicated['review'] as $case) {
            [$first, $second] = $case['refs'];
            $reviewNotes[$first][] = "Doublon possible avec {$second} ({$case['distance']} m, {$case['reason']}) : à vérifier";
            $reviewNotes[$second][] = "Doublon possible avec {$first} ({$case['distance']} m, {$case['reason']}) : à vérifier";
        }

        $rows = [];
        foreach ($deduplicated['rows'] as $row) {
            // Traceability: OSM type and id, original name, import date, snapshot date.
            $row['metadata'] = array_filter([
                ...($row['metadata'] ?? []),
                'osm_type' => $row['osm_type'],
                'osm_id' => $row['osm_id'],
                'osm_name' => $row['osm_name'],
                'imported_at' => $importDate,
                'osm_snapshot' => $snapshotDate,
                'review' => isset($reviewNotes[$row['external_ref']]) ? implode(' ; ', $reviewNotes[$row['external_ref']]) : null,
            ], fn (mixed $value): bool => $value !== null);
            unset($row['osm_type'], $row['osm_id'], $row['osm_name']);

            $report['by_category'][$row['category']] = ($report['by_category'][$row['category']] ?? 0) + 1;
            $report['unnamed'] += $row['name'] === null ? 1 : 0;
            $rows[] = $row;
        }
        $report['final'] = count($rows);
        $report['rows'] = $rows;

        $write = function () use ($rows, $existing, $source, $dryRun, &$report): void {
            foreach ($rows as $row) {
                // Always "imported": an import never grants the official status.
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
     * Same constraints as the API (FacilityRequest) and the database.
     *
     * @param  array<string, mixed>  $row
     * @return list<string>
     */
    private function validationErrors(array $row): array
    {
        [$west, $south, $east, $north] = GeometryValidator::DJIBOUTI_ENVELOPE;

        return Validator::make($row, [
            'name' => ['nullable', 'string', 'max:200'],
            'category' => ['required', Rule::enum(FacilityCategory::class)],
            'subcategory' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'longitude' => ['required', 'numeric', "between:{$west},{$east}"],
            'latitude' => ['required', 'numeric', "between:{$south},{$north}"],
            'external_ref' => ['required', 'string', 'max:100'],
            'metadata.*' => ['nullable', 'string', 'max:500'],
        ])->errors()->all();
    }

    /**
     * @param  array<string, mixed>  $element
     * @return array{name: string|null, category: string, subcategory: string, address: string|null, longitude: float, latitude: float, external_ref: string, metadata: array<string, string>|null, osm_type: string, osm_id: string, osm_name: string|null}|null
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
            'osm_type' => (string) $element['type'],
            'osm_id' => (string) $element['id'],
            'osm_name' => isset($tags['name']) ? mb_substr((string) $tags['name'], 0, 500) : null,
        ];
    }

    private function isInsideDjibouti(float $longitude, float $latitude): bool
    {
        [$west, $south, $east, $north] = GeometryValidator::DJIBOUTI_ENVELOPE;

        return $longitude >= $west && $longitude <= $east && $latitude >= $south && $latitude <= $north;
    }
}
