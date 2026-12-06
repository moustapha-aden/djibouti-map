<?php

namespace App\Modules\Administration\Services;

use Illuminate\Database\Eloquent\Model;

/**
 * Journal entries for the creation, update and deletion of geographic records.
 * Geometries are not copied into the journal (size): only the fact that they changed.
 */
class RecordJournal
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @param  list<string>  $fields
     */
    public function created(string $type, Model $record, array $fields, bool $withGeometry = false): void
    {
        $snapshot = AuditLogger::snapshot($record->getAttributes(), $fields);
        if ($withGeometry) {
            $snapshot['geometry'] = 'ajoutée';
        }

        $this->audit->record('created', $type, (int) $record->getKey(), $this->label($record), $snapshot);
    }

    /**
     * @param  array<string, mixed>  $before  Attributes before the update.
     * @param  array<string, mixed>  $validated  Validated input (decides which fields were submitted).
     * @param  list<string>  $fields
     * @param  string|null  $geometryChange  "ajoutée", "modifiée" or "supprimée".
     */
    public function updated(string $type, array $before, Model $after, array $validated, array $fields, ?string $geometryChange = null): void
    {
        $submitted = array_values(array_intersect($fields, array_keys($validated)));
        $changes = AuditLogger::diff($before, $after->getAttributes(), $submitted);
        if ($geometryChange !== null) {
            $changes['geometry'] = $geometryChange;
        }
        if ($changes === []) {
            return;
        }

        $this->audit->record('updated', $type, (int) $after->getKey(), $this->label($after), $changes);
    }

    /**
     * @param  list<string>  $fields
     */
    public function deleted(string $type, Model $record, array $fields): void
    {
        $this->audit->record('deleted', $type, (int) $record->getKey(), $this->label($record), AuditLogger::snapshot($record->getAttributes(), $fields));
    }

    /**
     * @param  array<string, mixed>|null  $before
     */
    public static function geometryChange(?array $before, array $validated): ?string
    {
        if (! array_key_exists('geometry', $validated)) {
            return null;
        }
        $hadGeometry = ($before['geometry'] ?? null) !== null;

        return match (true) {
            $validated['geometry'] === null => $hadGeometry ? 'supprimée' : null,
            $hadGeometry => 'modifiée',
            default => 'ajoutée',
        };
    }

    private function label(Model $record): string
    {
        if (method_exists($record, 'journalLabel')) {
            return $record->journalLabel();
        }
        $name = $record->getAttribute('name');
        $code = $record->getAttribute('code');

        return trim(($name ?? '(sans nom)').($code ? " ({$code})" : ''));
    }
}
