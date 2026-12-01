<?php

namespace App\Modules\UrbanInfrastructure\Console;

use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\UrbanInfrastructure\Services\OsmFacilityImporter;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use RuntimeException;

#[Signature('infrastructure:import-osm
    {--dry-run : Calcule le rapport sans rien écrire}
    {--endpoint=* : Serveur(s) Overpass à utiliser (par défaut : serveur principal puis miroirs)}')]
#[Description('Importe les équipements publics de Djibouti depuis OpenStreetMap (statut « importée », licence ODbL).')]
class ImportOsmFacilitiesCommand extends Command
{
    public function handle(OsmFacilityImporter $importer): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $endpoints = $this->option('endpoint') ?: OsmFacilityImporter::DEFAULT_ENDPOINTS;

        $this->info('Interrogation d\'OpenStreetMap (Overpass)…');
        try {
            $elements = $importer->fetch($endpoints);
        } catch (RuntimeException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $report = $importer->import($elements, $dryRun);

        $this->table(['Catégorie', 'Entités'], collect($report['by_category'])
            ->map(fn (int $count, string $category): array => [FacilityCategory::from($category)->label(), $count])
            ->values()
            ->all());

        $this->line(sprintf(
            '%s : %d créée(s), %d mise(s) à jour, %d protégée(s) (officielles ou modifiées à la main), %d ignorée(s) (non reconnues : %d, hors de Djibouti : %d).',
            $dryRun ? 'Simulation (rien n\'a été écrit)' : 'Import terminé',
            $report['created'],
            $report['updated'],
            $report['protected'],
            $report['unmapped'] + $report['outside'],
            $report['unmapped'],
            $report['outside'],
        ));
        $this->comment('Attribution obligatoire : © OpenStreetMap contributors (ODbL).');

        return self::SUCCESS;
    }
}
