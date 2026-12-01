<?php

namespace App\Modules\Geography\Console;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\GeoJsonImporter;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Validation\ValidationException;
use JsonException;

#[Signature('geography:import
    {level : region, district ou neighborhood}
    {path : Fichier GeoJSON (FeatureCollection, WGS 84)}
    {--source= : Source des données (obligatoire)}
    {--name-property=name : Propriété contenant le nom}
    {--code-property=code : Propriété contenant le code unique}
    {--parent-code-property= : Propriété contenant le code du parent (region_code / district_code par défaut)}
    {--description-property= : Propriété contenant la description}')]
#[Description('Importe des limites administratives depuis un fichier GeoJSON (statut « importée »).')]
class ImportGeoJsonCommand extends Command
{
    public function handle(GeoJsonImporter $importer): int
    {
        $level = GeoLevel::tryFrom((string) $this->argument('level'));
        if ($level === null) {
            $this->error('Niveau inconnu : region, district ou neighborhood.');

            return self::INVALID;
        }

        $source = (string) $this->option('source');
        if ($source === '') {
            $this->error('L\'option --source est obligatoire : indiquez la provenance des données.');

            return self::INVALID;
        }

        $path = (string) $this->argument('path');
        if (! is_file($path)) {
            $this->error("Fichier introuvable : {$path}");

            return self::FAILURE;
        }

        try {
            $collection = json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);
            $result = $importer->import($level, is_array($collection) ? $collection : [], array_filter([
                'source' => $source,
                'name_property' => $this->option('name-property'),
                'code_property' => $this->option('code-property'),
                'parent_code_property' => $this->option('parent-code-property'),
                'description_property' => $this->option('description-property'),
            ]));
        } catch (JsonException) {
            $this->error('Le fichier n\'est pas un JSON valide.');

            return self::FAILURE;
        } catch (ValidationException $exception) {
            $this->error('Import annulé : aucune donnée n\'a été écrite.');
            foreach ($exception->errors() as $key => $messages) {
                foreach ($messages as $message) {
                    $this->line("  [{$key}] {$message}");
                }
            }

            return self::FAILURE;
        }

        $this->info("Import terminé : {$result['created']} créé(s), {$result['updated']} mis à jour (statut « importée »).");

        return self::SUCCESS;
    }
}
