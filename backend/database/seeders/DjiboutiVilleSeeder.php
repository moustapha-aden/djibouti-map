<?php

namespace Database\Seeders;

use App\Modules\Administration\Services\RecordJournal;
use App\Modules\Districts\Models\District;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Regions\Models\Region;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Communes and neighbourhoods of Djibouti-ville (names only, NO boundaries: none is invented).
 *
 * - Communes Ras-Dika, Boulaos and Balbala: named by Décret n°2025-036/PR/MVUH (Journal officiel),
 *   stored at the second level (shown as "Commune" in the application).
 * - Neighbourhoods: list provided by the administrator on 02/12/2026 from public sources
 *   (Wikipédia, guides), status "pending" until validated.
 *
 * Idempotent (by code): existing entries are left untouched. Requires the Djibouti region (DJ-DJ).
 * Run with: php artisan db:seed --class=DjiboutiVilleSeeder
 */
class DjiboutiVilleSeeder extends Seeder
{
    private const DECREE = 'Décret n°2025-036/PR/MVUH (Journal officiel de la République de Djibouti)';

    private const LIST_SOURCE = 'Liste fournie par l\'administrateur le 02/12/2026 (sources publiques : Wikipédia, guides) — à vérifier';

    /**
     * Commune => [code, arrondissements, neighbourhoods [name => description|null]].
     *
     * @var array<string, array{code: string, arrondissements: string, neighborhoods: array<string, string|null>}>
     */
    private const COMMUNES = [
        'Ras-Dika' => [
            'code' => 'DJ-DJ-RAS-DIKA',
            'arrondissements' => '6e arrondissement',
            'neighborhoods' => [
                'Centre-ville' => 'Quartier européen : place du 27-Juin, place Ménélik, place Lagarde, quartier présidentiel et ministériel.',
                'Plateau du Serpent' => 'Quartier résidentiel et des ambassades.',
                'Plateau du Marabout' => 'Zone portuaire ancienne et résidentielle.',
                'Îlot du Héron' => 'Avec Héron Extension.',
                'La Plaine' => null,
                'Lotissement République' => null,
            ],
        ],
        'Boulaos' => [
            'code' => 'DJ-DJ-BOULAOS',
            'arrondissements' => '1er, 2e et 3e arrondissements',
            'neighborhoods' => [
                'Quartier 1' => 'Zone commerciale : marché central, place Mahmoud Harbi.',
                'Quartier 2' => null,
                'Quartier 3' => null,
                'Quartier 4' => null,
                'Quartier 5' => null,
                'Quartier 6' => null,
                'Quartier 7' => null,
                'Quartier 7 bis' => 'Aussi appelé Quartier 7A.',
                'Einguela' => 'Einguela 1 et 2.',
                'Arhiba' => null,
                'Boulaos' => null,
                'Ambouli' => null,
                'Stade' => null,
                'Progrès' => null,
                'Escale' => null,
                'Gabode' => 'Gabode 1 à 5.',
                'Haramous' => null,
                'Salines Ouest' => null,
                'Lotissement Riyad' => null,
                'Versailles' => null,
                'Village Lotah' => null,
            ],
        ],
        'Balbala' => [
            'code' => 'DJ-DJ-BALBALA',
            'arrondissements' => '4e et 5e arrondissements',
            'neighborhoods' => [
                'Balbala Caadi' => 'Balbala Ancien, aussi appelé Eega.',
                'Quartier 12' => null,
                'Quartier 14' => null,
                'Quartier 15' => null,
                'Wahledaba' => null,
                'Mousquetaire' => null,
                'Handicapés' => null,
                'Vietnam' => null,
                'Bache à Eau' => null,
                'Cité Cheikh Osman' => null,
                'Cité Cheikh Moussa' => null,
                'Cité Barwaqo' => 'Cité Barwaqo 1 et 2.',
                'Cité Hodan' => 'Cité Hodan 1 et 2.',
                'Cité Luxembourg' => null,
                'Lotissement 55 logements' => null,
                'Cité Nassib' => null,
                'Cité Millénium' => null,
                'Hayabley' => null,
                'Layabley' => null,
                'Warabaley' => null,
                'PK12' => null,
                'PK13' => null,
                'PK20' => null,
                'Nagad' => null,
            ],
        ],
    ];

    /** @var list<string> */
    private const JOURNAL_FIELDS = ['name', 'code', 'description', 'data_status', 'source'];

    public function run(RecordJournal $journal): void
    {
        $region = Region::query()->where('code', 'DJ-DJ')->first();
        if ($region === null) {
            $this->command?->error('Région Djibouti (DJ-DJ) introuvable : importez d\'abord les régions.');

            return;
        }

        $created = ['district' => 0, 'neighborhood' => 0];

        DB::transaction(function () use ($region, $journal, &$created): void {
            foreach (self::COMMUNES as $commune => $data) {
                $district = District::query()->firstOrNew(['code' => $data['code']]);
                if (! $district->exists) {
                    $district->fill([
                        'name' => $commune,
                        'description' => "Commune de Djibouti-ville ({$data['arrondissements']}). Nom fixé par le décret ; limites non disponibles.",
                        'data_status' => DataStatus::Pending,
                        'source' => self::DECREE,
                        'region_id' => $region->id,
                    ])->save();
                    $journal->created('district', $district, [...self::JOURNAL_FIELDS, 'region_id']);
                    $created['district']++;
                }

                foreach ($data['neighborhoods'] as $name => $note) {
                    $code = Str::limit($data['code'].'-'.Str::upper(Str::slug($name)), 50, '');
                    $neighborhood = Neighborhood::query()->firstOrNew(['code' => $code]);
                    if ($neighborhood->exists) {
                        continue;
                    }
                    $neighborhood->fill([
                        'name' => $name,
                        'description' => trim("Commune de {$commune}, {$data['arrondissements']}. ".($note ?? '')),
                        'data_status' => DataStatus::Pending,
                        'source' => self::LIST_SOURCE,
                        'district_id' => $district->id,
                    ])->save();
                    $journal->created('neighborhood', $neighborhood, [...self::JOURNAL_FIELDS, 'district_id']);
                    $created['neighborhood']++;
                }
            }
        });

        $this->command?->info("Djibouti-ville : {$created['district']} commune(s) et {$created['neighborhood']} quartier(s) ajoutés (sans limites, statut « en attente »).");
    }
}
