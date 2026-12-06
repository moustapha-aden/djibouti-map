<?php

namespace App\Modules\Neighborhoods\Console;

use App\Modules\Geography\Support\OverpassClient;
use App\Modules\Neighborhoods\Services\OsmPlaceImporter;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use JsonException;
use RuntimeException;

#[Signature('geography:import-osm-places
    {--dry-run : Calcule le rapport sans rien écrire}
    {--input= : Relit un instantané Overpass enregistré (importe exactement les données examinées)}
    {--save= : Enregistre la réponse Overpass dans ce fichier (instantané)}')]
#[Description('Positions des quartiers de Djibouti-ville depuis OpenStreetMap (noms et points seulement, jamais de limites ; ODbL).')]
class ImportOsmPlacesCommand extends Command
{
    public function handle(OsmPlaceImporter $importer, OverpassClient $overpass): int
    {
        try {
            if ($input = $this->option('input')) {
                [$elements, $snapshotDate] = $overpass->load($input);
                $this->info("Instantané relu : {$input} (aucun appel à Overpass).");
            } else {
                $this->info('Interrogation d\'OpenStreetMap (Overpass)…');
                $elements = $overpass->fetch(OsmPlaceImporter::QUERY);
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

        $this->newLine();
        $this->line("<options=bold>Instantané OSM :</> {$snapshotDate} — {$report['received']} lieux nommés reçus.");

        $this->line('<options=bold>Quartiers existants retrouvés</> (position OSM enregistrée, limites inchangées) :');
        $this->table(['Quartier', 'Commune', 'OSM', 'Résultat'], array_map(
            fn (array $row): array => [$row['name'], $row['commune'], $row['osm'], $row['result']],
            $report['matched'],
        ));

        $this->line('<options=bold>Quartiers créés</> (« en attente de validation », sans limites) :');
        $this->table(['Quartier', 'Commune', 'Code', 'OSM'], array_map(
            fn (array $row): array => [$row['name'], $row['commune'], $row['code'], $row['osm']],
            $report['created'],
        ));

        $this->line('<options=bold>Non créés</> (hors des contours des communes) :');
        $this->table(['Lieu', 'OSM'], array_map(fn (array $row): array => [$row['name'], $row['osm']], $report['outside']));

        $this->line('<options=bold>Écartés</> :');
        $this->table(['Lieu', 'OSM', 'Motif'], array_map(fn (array $row): array => [$row['name'], $row['osm'], $row['reason']], $report['excluded']));

        $this->line($dryRun
            ? '<fg=yellow>Simulation (--dry-run) : rien n\'a été écrit.</>'
            : sprintf('<fg=green>Terminé :</> %d position(s) ajoutée(s), %d quartier(s) créé(s).', count(array_filter($report['matched'], fn (array $row): bool => $row['result'] === 'position ajoutée')), count($report['created'])));

        return self::SUCCESS;
    }
}
