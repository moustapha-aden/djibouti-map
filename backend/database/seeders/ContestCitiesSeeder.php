<?php

namespace Database\Seeders;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\Regions\Models\Region;
use Illuminate\Database\Seeder;

/**
 * Cities of the contest « Ma ville, mon patrimoine »: one per region of the map (the contest
 * brief lists Djibouti-ville, Ali Sabieh, Arta, Dikhil, Obock and Tadjourah = the 6 regions).
 * The region "Djibouti" is shown as "Djibouti-ville". Registrations start closed.
 *
 * Idempotent: existing cities are left untouched. Run with:
 * php artisan db:seed --class=ContestCitiesSeeder
 */
class ContestCitiesSeeder extends Seeder
{
    /** @var array<string, string> Region name => contest display name, when they differ. */
    private const DISPLAY_NAMES = ['Djibouti' => 'Djibouti-ville'];

    public function run(): void
    {
        Region::query()->orderBy('name')->each(function (Region $region): void {
            ContestCity::query()->firstOrCreate(
                ['region_id' => $region->id],
                ['display_name' => self::DISPLAY_NAMES[$region->name] ?? $region->name, 'registration_open' => false],
            );
        });
    }
}
