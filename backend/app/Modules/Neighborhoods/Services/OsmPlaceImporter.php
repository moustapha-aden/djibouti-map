<?php

namespace App\Modules\Neighborhoods\Services;

use App\Modules\Administration\Services\RecordJournal;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Neighborhoods\Models\Neighborhood;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Positions of the neighbourhoods of Djibouti-ville from OpenStreetMap place nodes (ODbL).
 *
 * - An OSM place only gives a NAME and a POSITION (where the name is written): it is stored
 *   as `label_point`, never turned into a boundary (limits stay to be drawn by hand).
 * - Matched by normalised name with the existing neighbourhoods; an existing position is kept.
 * - Unmatched places are created as "pending" neighbourhoods, without boundary, in the commune
 *   whose boundary contains the point; places outside every commune are only reported.
 * - Public squares ("Place …") are not neighbourhoods and are left out.
 */
final class OsmPlaceImporter
{
    /** Place nodes of Djibouti-ville (bounding box of the urban area). */
    public const QUERY = '[out:json][timeout:90];node["place"~"^(suburb|quarter|neighbourhood)$"]["name"](11.50,43.03,11.63,43.20);out body;';

    public function __construct(private readonly RecordJournal $journal) {}

    /**
     * @param  list<array<string, mixed>>  $elements  Raw Overpass nodes.
     * @return array{
     *     received: int,
     *     matched: list<array{osm: string, name: string, commune: string, result: string}>,
     *     created: list<array{osm: string, name: string, commune: string, code: string}>,
     *     outside: list<array{osm: string, name: string}>,
     *     excluded: list<array{osm: string, name: string, reason: string}>
     * }
     */
    public function import(array $elements, bool $dryRun, string $snapshotDate): array
    {
        $report = ['received' => 0, 'matched' => [], 'created' => [], 'outside' => [], 'excluded' => []];

        DB::beginTransaction();
        try {
            $existing = $this->existingByKey();
            $seen = [];

            foreach ($elements as $element) {
                if (($element['type'] ?? null) !== 'node' || ! isset($element['lat'], $element['lon'], $element['tags']['name'])) {
                    continue;
                }
                $report['received']++;
                $name = trim((string) ($element['tags']['name:fr'] ?? $element['tags']['name']));
                $ref = "node/{$element['id']}";
                $longitude = (float) $element['lon'];
                $latitude = (float) $element['lat'];
                $key = self::key($name);

                if (preg_match('/^place\b/i', $name) === 1) {
                    $report['excluded'][] = ['osm' => $ref, 'name' => $name, 'reason' => 'Place publique, pas un quartier'];

                    continue;
                }
                if (isset($seen[$key])) {
                    $report['excluded'][] = ['osm' => $ref, 'name' => $name, 'reason' => "Même nom que {$seen[$key]}"];

                    continue;
                }
                $seen[$key] = $ref;

                $matches = $existing[$key] ?? [];
                if (count($matches) > 1) {
                    $report['excluded'][] = ['osm' => $ref, 'name' => $name, 'reason' => 'Plusieurs quartiers portent ce nom : à rattacher à la main'];

                    continue;
                }
                if (count($matches) === 1) {
                    $report['matched'][] = $this->locate($matches[0], $ref, $longitude, $latitude);

                    continue;
                }

                $created = $this->create($name, $ref, $longitude, $latitude, $snapshotDate);
                if ($created === null) {
                    $report['outside'][] = ['osm' => $ref, 'name' => $name];
                } else {
                    $report['created'][] = $created;
                }
            }

            $dryRun ? DB::rollBack() : DB::commit();
        } catch (\Throwable $exception) {
            DB::rollBack();

            throw $exception;
        }

        return $report;
    }

    /**
     * Comparison key: lowercase, no accents, without the leading "Cité (de)", "Le", "La"…
     * ("Cité de Einguela" = "Einguela", "Le Plateau du Marabout" = "Plateau du Marabout").
     */
    public static function key(string $name): string
    {
        $key = Str::lower(Str::ascii($name));
        $key = preg_replace("/['’\-]+/u", ' ', $key) ?? $key;
        $key = preg_replace('/\s+/', ' ', trim($key)) ?? $key;

        do {
            $previous = $key;
            $key = preg_replace('/^(cite|le|la|les|l)\s+(de|du|des|d)?\s*/', '', $key) ?? $key;
        } while ($key !== $previous && $key !== '');

        return $key === '' ? $previous : $key;
    }

    /**
     * @return array<string, list<object>> Existing neighbourhoods by comparison key.
     */
    private function existingByKey(): array
    {
        $rows = DB::table('neighborhoods')
            ->join('districts', 'districts.id', '=', 'neighborhoods.district_id')
            ->select('neighborhoods.id', 'neighborhoods.name', 'districts.name as commune')
            ->selectRaw('ST_X(neighborhoods.label_point) AS lon, ST_Y(neighborhoods.label_point) AS lat')
            ->get();

        $byKey = [];
        foreach ($rows as $row) {
            $byKey[self::key($row->name)][] = $row;
        }

        return $byKey;
    }

    /**
     * @return array{osm: string, name: string, commune: string, result: string}
     */
    private function locate(object $neighborhood, string $ref, float $longitude, float $latitude): array
    {
        $line = ['osm' => $ref, 'name' => $neighborhood->name, 'commune' => $neighborhood->commune];
        if ($neighborhood->lon !== null) {
            return $line + ['result' => 'position déjà enregistrée, conservée'];
        }

        DB::update(
            'UPDATE neighborhoods SET label_point = ST_SetSRID(ST_MakePoint(?, ?), 4326), updated_at = NOW() WHERE id = ?',
            [$longitude, $latitude, $neighborhood->id],
        );

        return $line + ['result' => 'position ajoutée'];
    }

    /**
     * @return array{osm: string, name: string, commune: string, code: string}|null Null when no commune contains the point.
     */
    private function create(string $name, string $ref, float $longitude, float $latitude, string $snapshotDate): ?array
    {
        $communes = DB::select(
            'SELECT id, name, code FROM districts WHERE geometry IS NOT NULL AND ST_Covers(geometry, ST_SetSRID(ST_MakePoint(?, ?), 4326))',
            [$longitude, $latitude],
        );
        if (count($communes) !== 1) {
            return null;
        }
        $commune = $communes[0];

        $base = Str::limit($commune->code.'-'.Str::upper(Str::slug($name)), 46, '');
        $code = $base;
        for ($suffix = 2; DB::table('neighborhoods')->where('code', $code)->exists(); $suffix++) {
            $code = "{$base}-{$suffix}";
        }

        $neighborhood = new Neighborhood([
            'name' => $name,
            'code' => $code,
            'description' => "Quartier signalé par OpenStreetMap dans la commune de {$commune->name}. Position du nom seulement : limites non disponibles, à dessiner.",
            'data_status' => DataStatus::Pending,
            'source' => "OpenStreetMap contributors (ODbL), {$ref}, instantané {$snapshotDate} — position uniquement",
            'district_id' => $commune->id,
        ]);
        $neighborhood->save();
        DB::update(
            'UPDATE neighborhoods SET label_point = ST_SetSRID(ST_MakePoint(?, ?), 4326) WHERE id = ?',
            [$longitude, $latitude, $neighborhood->id],
        );
        $this->journal->created('neighborhood', $neighborhood, ['name', 'code', 'description', 'data_status', 'source', 'district_id']);

        return ['osm' => $ref, 'name' => $name, 'commune' => $commune->name, 'code' => $code];
    }
}
