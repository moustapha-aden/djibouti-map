<?php

namespace App\Modules\UrbanInfrastructure\Services;

use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;

/**
 * Maps OpenStreetMap tags to facility categories. Rules are explicit and
 * ordered; unmapped features are ignored (never guessed).
 */
final class OsmTagMapper
{
    /**
     * [tag key, accepted values (null = any value), category]
     *
     * @var list<array{string, list<string>|null, FacilityCategory}>
     */
    private const RULES = [
        ['amenity', ['school', 'college', 'university', 'kindergarten'], FacilityCategory::Education],
        ['amenity', ['hospital', 'clinic', 'doctors', 'pharmacy', 'dentist'], FacilityCategory::Health],
        ['healthcare', null, FacilityCategory::Health],
        ['amenity', ['police', 'fire_station'], FacilityCategory::Security],
        ['amenity', ['townhall', 'courthouse'], FacilityCategory::Administration],
        ['office', ['government'], FacilityCategory::Administration],
        ['amenity', ['place_of_worship'], FacilityCategory::Worship],
        ['amenity', ['bus_station', 'ferry_terminal'], FacilityCategory::Transport],
        ['aeroway', ['aerodrome'], FacilityCategory::Transport],
        ['man_made', ['water_tower', 'water_works', 'wastewater_plant'], FacilityCategory::Utilities],
        ['power', ['plant'], FacilityCategory::Utilities],
        ['leisure', ['stadium', 'sports_centre'], FacilityCategory::SportCulture],
        ['amenity', ['library', 'theatre', 'cinema', 'arts_centre', 'community_centre'], FacilityCategory::SportCulture],
    ];

    /** Tags copied into the facility metadata when present. */
    public const METADATA_TAGS = [
        'operator', 'phone', 'contact:phone', 'website', 'contact:website', 'opening_hours',
        'religion', 'denomination', 'healthcare:speciality', 'isced:level', 'capacity', 'beds',
        'name:ar', 'name:en', 'wikidata',
    ];

    /**
     * @param  array<string, string>  $tags
     * @return array{category: FacilityCategory, subcategory: string}|null
     */
    public function map(array $tags): ?array
    {
        foreach (self::RULES as [$key, $values, $category]) {
            $value = $tags[$key] ?? null;
            if ($value !== null && ($values === null || in_array($value, $values, true))) {
                return ['category' => $category, 'subcategory' => mb_substr($value, 0, 50)];
            }
        }

        return null;
    }

    /**
     * Overpass QL query: mapped features inside Djibouti (country boundary from OSM).
     */
    public static function overpassQuery(): string
    {
        $selectors = collect(self::RULES)
            ->map(fn (array $rule): string => $rule[1] === null
                ? "nwr[\"{$rule[0]}\"](area.dj);"
                : "nwr[\"{$rule[0]}\"~\"^(".implode('|', $rule[1]).')$"](area.dj);')
            ->unique()
            ->implode("\n  ");

        return <<<QL
[out:json][timeout:180];
area["ISO3166-1"="DJ"][admin_level=2]->.dj;
(
  {$selectors}
);
out center tags;
QL;
    }
}
