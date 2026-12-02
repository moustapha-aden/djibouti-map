<?php

namespace App\Modules\UrbanInfrastructure\Console;

use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\UrbanInfrastructure\Services\OsmFacilityImporter;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use JsonException;
use RuntimeException;

#[Signature('infrastructure:import-osm
    {--dry-run : Calcule le rapport sans rien écrire}
    {--input= : Relit un instantané Overpass enregistré (importe exactement les données examinées)}
    {--save= : Enregistre la réponse Overpass dans ce fichier (instantané)}
    {--csv= : Écrit la liste détaillée des équipements retenus dans ce fichier CSV}
    {--endpoint=* : Serveur(s) Overpass à utiliser (par défaut : serveur principal puis miroirs)}')]
#[Description('Importe les équipements publics de Djibouti depuis OpenStreetMap (statut « importée », licence ODbL).')]
class ImportOsmFacilitiesCommand extends Command
{
    public function handle(OsmFacilityImporter $importer): int
    {
        $dryRun = (bool) $this->option('dry-run');

        try {
            [$elements, $snapshotDate] = $this->loadElements($importer);
        } catch (RuntimeException|JsonException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $report = $importer->import($elements, $dryRun, $snapshotDate);

        $this->newLine();
        $this->line("<options=bold>Instantané OSM :</> {$snapshotDate}");
        $this->line(sprintf(
            '<options=bold>Éléments :</> %d reçus, %d non reconnus, %d hors de Djibouti, %d invalides, %d doublon(s) supprimé(s) → <options=bold>%d équipements</> (%d sans nom).',
            $report['received'], $report['unmapped'], $report['outside'], count($report['invalid']),
            count($report['removed']), $report['final'], $report['unnamed'],
        ));

        $this->table(['Catégorie', 'Équipements'], collect(FacilityCategory::cases())
            ->map(fn (FacilityCategory $category): array => [$category->label(), $report['by_category'][$category->value] ?? 0])
            ->push(['Total', $report['final']])
            ->all());

        $this->line('<options=bold>Doublons supprimés</> (point + contour, même catégorie et même nom, < 50 m ; contour conservé) :');
        $this->table(['Nom', 'Supprimé (point)', 'Conservé (contour)', 'Distance'], array_map(
            fn (array $case): array => [$case['name'], $case['removed'], $case['kept'], "{$case['distance']} m"],
            $report['removed'],
        ));

        $this->line('<options=bold>Cas ambigus</> (conservés, marqués « à vérifier ») :');
        $this->table(['Nom', 'Identifiants OSM', 'Distance', 'Motif'], array_map(
            fn (array $case): array => [$case['name'], implode(' ↔ ', $case['refs']), "{$case['distance']} m", $case['reason']],
            $report['review'],
        ));

        foreach ($report['invalid'] as $invalid) {
            $this->warn("Invalide {$invalid['ref']} : ".implode(' ', $invalid['errors']));
        }

        if ($csv = $this->option('csv')) {
            $this->writeCsv($csv, $report['rows']);
            $this->info("Liste détaillée écrite dans {$csv}");
        }

        $this->line(sprintf(
            '%s : %d créé(s), %d mis à jour, %d protégé(s) (officiels ou modifiés à la main). Statut appliqué : « importée ».',
            $dryRun ? 'Simulation (rien n\'a été écrit)' : 'Import terminé',
            $report['created'], $report['updated'], $report['protected'],
        ));
        $this->comment('Attribution obligatoire : © OpenStreetMap contributors (ODbL).');

        return self::SUCCESS;
    }

    /**
     * @return array{list<array<string, mixed>>, string}
     *
     * @throws RuntimeException|JsonException
     */
    private function loadElements(OsmFacilityImporter $importer): array
    {
        if ($input = $this->option('input')) {
            if (! is_file($input)) {
                throw new RuntimeException("Instantané introuvable : {$input}");
            }
            $snapshot = json_decode((string) file_get_contents($input), true, flags: JSON_THROW_ON_ERROR);
            if (! is_array($snapshot['elements'] ?? null)) {
                throw new RuntimeException("Instantané invalide (« elements » manquant) : {$input}");
            }
            $this->info("Instantané relu : {$input} (aucun appel à Overpass).");

            return [$snapshot['elements'], (string) ($snapshot['fetched_at'] ?? 'inconnu')];
        }

        $this->info('Interrogation d\'OpenStreetMap (Overpass)…');
        $elements = $importer->fetch($this->option('endpoint') ?: OsmFacilityImporter::DEFAULT_ENDPOINTS);
        $fetchedAt = now()->toIso8601String();

        if ($save = $this->option('save')) {
            file_put_contents($save, json_encode(['fetched_at' => $fetchedAt, 'elements' => $elements], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
            $this->info("Instantané enregistré : {$save}");
        }

        return [$elements, $fetchedAt];
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     */
    private function writeCsv(string $path, array $rows): void
    {
        $handle = fopen($path, 'w');
        fwrite($handle, "\xEF\xBB\xBF"); // UTF-8 BOM for spreadsheet software
        fputcsv($handle, ['osm_type', 'osm_id', 'identifiant', 'categorie', 'type', 'nom', 'nom_original_osm', 'longitude', 'latitude', 'a_verifier'], ';');
        foreach ($rows as $row) {
            fputcsv($handle, [
                $row['metadata']['osm_type'] ?? '',
                $row['metadata']['osm_id'] ?? '',
                $row['external_ref'],
                FacilityCategory::from($row['category'])->label(),
                $row['subcategory'],
                $row['name'] ?? '(sans nom)',
                $row['metadata']['osm_name'] ?? '',
                number_format($row['longitude'], 6, '.', ''),
                number_format($row['latitude'], 6, '.', ''),
                $row['metadata']['review'] ?? '',
            ], ';');
        }
        fclose($handle);
    }
}
