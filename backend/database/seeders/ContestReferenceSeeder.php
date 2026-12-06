<?php

namespace Database\Seeders;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\ContestTerritory\Enums\ExclusionReason;
use App\Modules\ContestTerritory\Models\ExcludedZone;
use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\Districts\Models\District;
use App\Modules\Regions\Models\Region;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Starting reference data of the contest, from the files of the `seed/` folder at the repository
 * root: cities (reference.json), schools (reference.json), sectors (sectors.geojson) and excluded
 * zones (zones.geojson). Sectors and zones are hand-drawn working zones, not boundaries.
 *
 * Replayable and all-or-nothing: what already exists (same region, same school name in the city,
 * same sector code, same zone name in the city) is never modified. Run with:
 * php artisan db:seed --class=ContestReferenceSeeder
 */
class ContestReferenceSeeder extends Seeder
{
    private const SOURCE = 'Référentiel de départ du concours (seed/reference.json)';

    /** @var array<string, string> Status of the seed files => sector status. */
    private const STATUSES = ['valide' => 'published', 'soumis' => 'pending_commune', 'brouillon' => 'draft'];

    /** @var array<string, int> Seed city id => contest_cities.id */
    private array $cities = [];

    public function run(): void
    {
        $reference = $this->load('reference.json');
        $sectors = $this->load('sectors.geojson');
        $zones = $this->load('zones.geojson');

        DB::transaction(function () use ($reference, $sectors, $zones): void {
            $this->seedCities($reference['cities'] ?? []);
            $this->seedSchools($reference['establishments'] ?? []);
            $this->seedSectors($sectors['features'] ?? []);
            $this->seedZones($zones['features'] ?? []);
        });
    }

    /**
     * Cities are the regions of the map; a new city takes the seed's "open" flag.
     *
     * @param  list<array{id: string, name: string, open?: bool}>  $cities
     */
    private function seedCities(array $cities): void
    {
        $created = 0;
        foreach ($cities as $city) {
            $existing = ContestCity::query()->get()->first(fn (ContestCity $candidate): bool => $this->same($candidate->display_name, $city['name']));
            if ($existing === null) {
                $regionName = $city['name'] === 'Djibouti-ville' ? 'Djibouti' : $city['name'];
                $region = Region::query()->get()->first(fn (Region $candidate): bool => $this->same($candidate->name, $regionName))
                    ?? throw new RuntimeException("Région introuvable pour la ville « {$city['name']} ».");
                $existing = ContestCity::query()->firstOrCreate(
                    ['region_id' => $region->id],
                    ['display_name' => $city['name'], 'registration_open' => (bool) ($city['open'] ?? false)],
                );
                $created += $existing->wasRecentlyCreated ? 1 : 0;
            }
            $this->cities[$city['id']] = $existing->id;
        }
        $this->command?->info("Villes : {$created} créée(s), ".(count($cities) - $created).' déjà présente(s).');
    }

    /**
     * @param  list<array{city: string, name: string}>  $schools
     */
    private function seedSchools(array $schools): void
    {
        $created = 0;
        foreach ($schools as $school) {
            $model = ContestSchool::query()->firstOrCreate(
                ['city_id' => $this->city($school['city']), 'name' => $school['name']],
                ['source' => self::SOURCE],
            );
            $created += $model->wasRecentlyCreated ? 1 : 0;
        }
        $this->command?->info("Établissements : {$created} créé(s), ".(count($schools) - $created).' déjà présent(s).');
    }

    /**
     * @param  list<array{properties: array<string, mixed>, geometry: array<string, mixed>}>  $features
     */
    private function seedSectors(array $features): void
    {
        $districts = District::query()->get(['id', 'name']);
        $created = 0;
        foreach ($features as $feature) {
            $properties = $feature['properties'];
            if (Sector::query()->where('code', $properties['code'])->exists()) {
                continue;
            }
            $status = self::STATUSES[$properties['status'] ?? 'brouillon'] ?? throw new RuntimeException("Statut inconnu pour le secteur {$properties['code']}.");
            $commune = $properties['commune'] ?? null;
            $districtId = $commune === null ? null : $districts->first(fn (District $district): bool => $this->same($district->name, $commune))?->id;
            if ($commune !== null && $districtId === null) {
                $this->command?->warn("Secteur {$properties['code']} : commune « {$commune} » introuvable, enregistré sans commune.");
            }

            $geometry = $this->geometry($feature['geometry'], 'Polygon', "secteur {$properties['code']}");
            $id = DB::table('contest_sectors')->insertGetId([
                'code' => $properties['code'],
                'name' => $properties['name'],
                'city_id' => $this->city($properties['city']),
                'district_id' => $districtId,
                'capacity' => (int) $properties['capacity'],
                'status' => $status,
                'geometry' => DB::raw("ST_SetSRID(ST_GeomFromGeoJSON('".str_replace("'", "''", $geometry)."'), 4326)"),
                'version' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            DB::insert(
                'INSERT INTO contest_sector_versions (sector_id, version, geometry, created_at) SELECT id, version, geometry, now() FROM contest_sectors WHERE id = ?',
                [$id],
            );
            $created++;
        }
        $this->command?->info("Secteurs : {$created} créé(s), ".(count($features) - $created).' déjà présent(s).');
    }

    /**
     * @param  list<array{properties: array<string, mixed>, geometry: array<string, mixed>}>  $features
     */
    private function seedZones(array $features): void
    {
        $created = 0;
        foreach ($features as $feature) {
            $name = $feature['properties']['name'];
            $cityId = isset($feature['properties']['city']) ? $this->city($feature['properties']['city']) : null;
            if (ExcludedZone::query()->where('name', $name)->where('city_id', $cityId)->exists()) {
                continue;
            }
            $geometry = $this->geometry($feature['geometry'], null, "zone « {$name} »");
            DB::table('contest_excluded_zones')->insert([
                'name' => $name,
                'reason' => $this->reason($name)->value,
                'city_id' => $cityId,
                'geometry' => DB::raw("ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON('".str_replace("'", "''", $geometry)."'), 4326))"),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $created++;
        }
        $this->command?->info("Zones exclues : {$created} créée(s), ".(count($features) - $created).' déjà présente(s).');
    }

    private function reason(string $name): ExclusionReason
    {
        $key = Str::lower(Str::ascii($name));

        return match (true) {
            str_contains($key, 'aeroport') => ExclusionReason::Airport,
            str_contains($key, 'port') => ExclusionReason::Port,
            str_contains($key, 'militaire') || str_contains($key, 'camp') => ExclusionReason::Military,
            default => ExclusionReason::Other,
        };
    }

    /**
     * Checks the GeoJSON geometry with PostGIS (valid, not empty) and returns it as JSON.
     *
     * @param  array<string, mixed>  $geometry
     */
    private function geometry(array $geometry, ?string $expectedType, string $label): string
    {
        if ($expectedType !== null && ($geometry['type'] ?? null) !== $expectedType) {
            throw new RuntimeException("Géométrie de type {$expectedType} attendue pour le {$label}.");
        }
        $json = json_encode($geometry, JSON_THROW_ON_ERROR);
        $valid = DB::selectOne('SELECT ST_IsValid(g) AND NOT ST_IsEmpty(g) AS ok FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON(?), 4326) AS g) AS t', [$json])->ok;
        if (! $valid) {
            throw new RuntimeException("Géométrie invalide pour le {$label}.");
        }

        return $json;
    }

    private function city(string $seedId): int
    {
        return $this->cities[$seedId] ?? throw new RuntimeException("Ville « {$seedId} » absente de reference.json.");
    }

    /** Names compared without accents, case, hyphens or extra spaces ("Ras Dika" = "Ras-Dika"). */
    private function same(?string $a, ?string $b): bool
    {
        $normalize = fn (?string $value): string => preg_replace('/[\s\-]+/', ' ', Str::lower(Str::ascii(trim((string) $value)))) ?? '';

        return $normalize($a) === $normalize($b);
    }

    /**
     * @return array<string, mixed>
     */
    private function load(string $name): array
    {
        $path = base_path("../seed/{$name}");
        if (! is_file($path)) {
            throw new RuntimeException("Fichier introuvable : seed/{$name}.");
        }

        return json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);
    }
}
