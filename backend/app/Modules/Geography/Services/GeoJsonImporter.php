<?php

namespace App\Modules\Geography\Services;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Imports administrative areas from a GeoJSON FeatureCollection.
 *
 * All-or-nothing: every feature is validated first; if any is invalid, nothing
 * is written and the errors are reported per feature. Imported areas get the
 * "imported" status and the given source. Official areas are never overwritten.
 */
final class GeoJsonImporter
{
    public const MAX_FEATURES = 5000;

    public function __construct(
        private readonly GeometryValidator $geometryValidator,
        private readonly GeometryWriter $geometryWriter,
    ) {}

    /**
     * @param  array<string, mixed>  $collection
     * @param  array{source: string, name_property?: string, code_property?: string, parent_code_property?: string|null, description_property?: string|null}  $options
     * @return array{created: int, updated: int}
     *
     * @throws ValidationException
     */
    public function import(GeoLevel $level, array $collection, array $options): array
    {
        $features = $this->features($collection);
        $nameProperty = $options['name_property'] ?? 'name';
        $codeProperty = $options['code_property'] ?? 'code';
        $parentCodeProperty = $options['parent_code_property'] ?? ($level->parent() ? $level->parent()->value.'_code' : null);
        $descriptionProperty = $options['description_property'] ?? null;

        $parentIds = $level->parent()
            ? DB::table($level->parent()->table())->pluck('id', 'code')->all()
            : [];
        $existing = DB::table($level->table())->get(['id', 'code', 'data_status'])->keyBy('code');

        $errors = [];
        $rows = [];
        $seenCodes = [];

        foreach ($features as $index => $feature) {
            $key = "features.{$index}";
            $properties = is_array($feature['properties'] ?? null) ? $feature['properties'] : [];
            $name = trim((string) ($properties[$nameProperty] ?? ''));
            $code = trim((string) ($properties[$codeProperty] ?? ''));

            if ($name === '') {
                $errors[$key][] = "Propriété « {$nameProperty} » (nom) manquante.";
            }
            if ($code === '' || ! preg_match('/^[A-Za-z0-9_-]{1,50}$/', $code)) {
                $errors[$key][] = "Propriété « {$codeProperty} » (code) manquante ou invalide.";
            } elseif (isset($seenCodes[$code])) {
                $errors[$key][] = "Code « {$code} » en double dans le fichier.";
            } elseif (($existing[$code]->data_status ?? null) === DataStatus::Official->value) {
                $errors[$key][] = "Le code « {$code} » correspond à une donnée officielle : elle ne peut pas être remplacée par un import.";
            }
            $seenCodes[$code] = true;

            $parentId = null;
            if ($parentCodeProperty !== null) {
                $parentCode = trim((string) ($properties[$parentCodeProperty] ?? ''));
                $parentId = $parentIds[$parentCode] ?? null;
                if ($parentId === null) {
                    $errors[$key][] = "Parent introuvable : aucune {$level->parent()->label()} avec le code « {$parentCode} » (propriété « {$parentCodeProperty} »).";
                }
            }

            foreach ($this->geometryValidator->validate($feature['geometry'] ?? null) as $message) {
                $errors[$key][] = $message;
            }

            $rows[] = [
                'name' => mb_substr($name, 0, 150),
                'code' => $code,
                'description' => $descriptionProperty ? ($properties[$descriptionProperty] ?? null) : null,
                'parent_id' => $parentId,
                'geometry' => $feature['geometry'] ?? null,
            ];
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        return DB::transaction(fn (): array => $this->write($level, $rows, $existing->all(), $options['source']));
    }

    /**
     * @param  array<string, mixed>  $collection
     * @return list<array<string, mixed>>
     */
    private function features(array $collection): array
    {
        if (($collection['type'] ?? null) !== 'FeatureCollection' || ! is_array($collection['features'] ?? null)) {
            throw ValidationException::withMessages(['file' => 'Le fichier doit être une FeatureCollection GeoJSON.']);
        }

        $count = count($collection['features']);
        if ($count === 0 || $count > self::MAX_FEATURES) {
            throw ValidationException::withMessages(['file' => 'Le fichier doit contenir entre 1 et '.self::MAX_FEATURES.' entités.']);
        }

        return array_values($collection['features']);
    }

    /**
     * @param  list<array{name: string, code: string, description: mixed, parent_id: int|null, geometry: array<string, mixed>}>  $rows
     * @param  array<string, object>  $existing
     * @return array{created: int, updated: int}
     */
    private function write(GeoLevel $level, array $rows, array $existing, string $source): array
    {
        $table = $level->table();
        $parentKey = $level->parentKey();
        $counts = ['created' => 0, 'updated' => 0];
        $now = now();

        foreach ($rows as $row) {
            $attributes = array_filter([
                'name' => $row['name'],
                'description' => $row['description'],
                'data_status' => DataStatus::Imported->value,
                'source' => $source,
                'updated_at' => $now,
            ], fn (mixed $value): bool => $value !== null);

            if ($parentKey) {
                $attributes[$parentKey] = $row['parent_id'];
            }

            if (isset($existing[$row['code']])) {
                $id = $existing[$row['code']]->id;
                DB::table($table)->where('id', $id)->update($attributes);
                $counts['updated']++;
            } else {
                $id = DB::table($table)->insertGetId($attributes + ['code' => $row['code'], 'created_at' => $now]);
                $counts['created']++;
            }

            $this->geometryWriter->write($level, $id, $row['geometry']);
        }

        return $counts;
    }
}
