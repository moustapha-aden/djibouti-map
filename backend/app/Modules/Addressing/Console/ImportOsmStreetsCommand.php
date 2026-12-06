<?php

namespace App\Modules\Addressing\Console;

use App\Modules\Addressing\Services\OsmStreetImporter;
use App\Modules\Geography\Support\OverpassClient;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use JsonException;
use RuntimeException;

#[Signature('addressing:import-osm-streets
    {--dry-run : Calcule le rapport sans rien écrire}
    {--input= : Relit un instantané Overpass enregistré (importe exactement les données examinées)}
    {--save= : Enregistre la réponse Overpass dans ce fichier (instantané)}')]
#[Description('Importe les rues nommées de Djibouti-ville depuis OpenStreetMap (statut « proposée », licence ODbL).')]
class ImportOsmStreetsCommand extends Command
{
    public function handle(OsmStreetImporter $importer, OverpassClient $overpass): int
    {
        try {
            if ($input = $this->option('input')) {
                [$elements, $snapshotDate] = $overpass->load($input);
                $this->info("Instantané relu : {$input} (aucun appel à Overpass).");
            } else {
                $this->info('Interrogation d\'OpenStreetMap (Overpass)…');
                $elements = $overpass->fetch(OsmStreetImporter::QUERY);
                $snapshotDate = now()->toIso8601String();
                if ($save = $this->option('save')) {
                    $overpass->save($save, $elements, $snapshotDate);
                    $this->info("Instantané enregistré : {$save}");
                }
            }
        } catch (RuntimeException|JsonException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $dryRun = (bool) $this->option('dry-run');
        $report = $importer->import($elements, $dryRun, $snapshotDate);
        $counts = array_count_values(array_column($report['streets'], 'result'));

        $this->newLine();
        $this->line("<options=bold>Instantané OSM :</> {$snapshotDate} — {$report['received']} tronçons nommés reçus, {$report['ignored']} écartés (chemins, escaliers, chantiers…).");
        $this->table(['Rue', 'Code', 'Tronçons', 'Longueur', 'Type OSM', 'Résultat'], array_map(
            fn (array $row): array => [$row['name'], $row['code'], $row['ways'], "{$row['length_m']} m", $row['types'], $row['result']],
            $report['streets'],
        ));
        $this->line(sprintf(
            '%s %d rue(s) : %d importée(s), %d déjà importée(s), %d déjà saisie(s) à la main.',
            $dryRun ? '<fg=yellow>Simulation (--dry-run) : rien n\'a été écrit.</>' : '<fg=green>Terminé :</>',
            count($report['streets']), $counts['importée'] ?? 0, $counts['déjà importée'] ?? 0,
            $counts['existe déjà (saisie manuelle) : non importée'] ?? 0,
        ));

        return self::SUCCESS;
    }
}
