<?php

namespace App\Modules\Addressing\Services;

use App\Modules\Addressing\Enums\StreetStatus;
use App\Modules\Addressing\Models\Street;
use App\Modules\Administration\Services\RecordJournal;
use App\Modules\Geography\Services\GeometryValidator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Named streets of Djibouti-ville from OpenStreetMap (ODbL), as "proposed" streets.
 *
 * - OSM cuts a street into many ways: ways with the same name that touch or nearly touch
 *   (≈ 50 m) form one street; the same name in two distant places gives two streets.
 * - Code "OSM-W<smallest way id>": a second run skips the streets already imported.
 * - A street already entered by hand with the same name is left alone (reported).
 * - Footways, paths, steps and roads under construction are left out (roundabouts are kept: landmarks).
 */
final class OsmStreetImporter
{
    /** Named ways of the urban area, with their geometry. */
    public const QUERY = '[out:json][timeout:120];way["highway"]["name"](11.50,43.03,11.63,43.20);out tags geom;';

    /** @var list<string> */
    private const EXCLUDED_TYPES = ['construction', 'proposed', 'abandoned', 'footway', 'path', 'steps', 'cycleway', 'bridleway', 'platform', 'corridor', 'elevator', 'raceway', 'bus_stop', 'via_ferrata'];

    /** Ways of the same name closer than this (degrees ≈ 55 m) belong to the same street. */
    private const CLUSTER_DISTANCE = 0.0005;

    public function __construct(
        private readonly StreetService $streets,
        private readonly RecordJournal $journal,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $elements  Raw Overpass ways (out geom).
     * @return array{
     *     received: int, ignored: int,
     *     streets: list<array{code: string, name: string, ways: int, length_m: int, types: string, result: string}>
     * }
     */
    public function import(array $elements, bool $dryRun, string $snapshotDate): array
    {
        $report = ['received' => 0, 'ignored' => 0, 'streets' => []];

        DB::beginTransaction();
        try {
            DB::statement('DROP TABLE IF EXISTS osm_street_ways');
            DB::statement('CREATE TEMPORARY TABLE osm_street_ways (id BIGINT, name TEXT, highway TEXT, geom geometry(LineString, 4326))');

            foreach ($elements as $element) {
                if (($element['type'] ?? null) !== 'way' || ! isset($element['tags']['name'], $element['geometry'])) {
                    continue;
                }
                $report['received']++;
                $highway = (string) ($element['tags']['highway'] ?? '');
                $coordinates = array_map(fn (array $node): array => [(float) $node['lon'], (float) $node['lat']], $element['geometry']);
                if (in_array($highway, self::EXCLUDED_TYPES, true) || count($coordinates) < 2) {
                    $report['ignored']++;

                    continue;
                }
                DB::insert(
                    'INSERT INTO osm_street_ways VALUES (?, ?, ?, ST_SetSRID(ST_GeomFromGeoJSON(?), 4326))',
                    [$element['id'], trim((string) ($element['tags']['name:fr'] ?? $element['tags']['name'])), $highway, json_encode(['type' => 'LineString', 'coordinates' => $coordinates], JSON_THROW_ON_ERROR)],
                );
            }

            [$west, $south, $east, $north] = GeometryValidator::DJIBOUTI_ENVELOPE;
            $groups = DB::select(
                'SELECT MIN(name) AS name, MIN(id) AS first_id, COUNT(*) AS ways, string_agg(DISTINCT highway, \', \') AS types,
                        ROUND(SUM(ST_Length(geom::geography)))::int AS length_m,
                        ST_AsGeoJSON(ST_Multi(ST_LineMerge(ST_Collect(geom))), 7) AS geojson,
                        string_agg(id::text, \', \' ORDER BY id) AS way_ids
                 FROM (SELECT *, ST_ClusterDBSCAN(geom, eps := ?::float8, minpoints := 1) OVER (PARTITION BY lower(name)) AS cluster FROM osm_street_ways
                       WHERE ST_Within(geom, ST_MakeEnvelope(?, ?, ?, ?, 4326))) AS ways
                 GROUP BY lower(name), cluster
                 ORDER BY MIN(name), MIN(id)',
                [self::CLUSTER_DISTANCE, $west, $south, $east, $north],
            );

            DB::statement('DROP TABLE osm_street_ways');

            foreach ($groups as $group) {
                $report['streets'][] = $this->importGroup($group, $snapshotDate);
            }

            $dryRun ? DB::rollBack() : DB::commit();
        } catch (\Throwable $exception) {
            DB::rollBack();

            throw $exception;
        }

        return $report;
    }

    /**
     * @return array{code: string, name: string, ways: int, length_m: int, types: string, result: string}
     */
    private function importGroup(object $group, string $snapshotDate): array
    {
        $code = "OSM-W{$group->first_id}";
        $line = ['code' => $code, 'name' => $group->name, 'ways' => (int) $group->ways, 'length_m' => (int) $group->length_m, 'types' => $group->types];

        if (Street::query()->where('code', $code)->exists()) {
            return $line + ['result' => 'déjà importée'];
        }
        if (Street::query()->whereRaw('lower(name) = lower(?)', [$group->name])->where('code', 'not like', 'OSM-%')->exists()) {
            return $line + ['result' => 'existe déjà (saisie manuelle) : non importée'];
        }

        $street = $this->streets->create([
            'name' => Str::limit($group->name, 200, ''),
            'code' => $code,
            'status' => StreetStatus::Proposed->value,
            'description' => "Importée d'OpenStreetMap ({$group->ways} tronçon(s), type : {$group->types}, ≈ {$group->length_m} m). Nom et tracé à vérifier par la commune.\nWays OSM : {$group->way_ids}.",
            'source' => "OpenStreetMap contributors (ODbL), instantané {$snapshotDate}",
            'geometry' => json_decode($group->geojson, true, flags: JSON_THROW_ON_ERROR),
        ], null);
        $this->journal->created('street', $street, ['name', 'code', 'description', 'status', 'source'], withGeometry: true);

        return $line + ['result' => 'importée'];
    }
}
