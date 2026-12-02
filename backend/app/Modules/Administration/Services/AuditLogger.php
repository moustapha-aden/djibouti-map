<?php

namespace App\Modules\Administration\Services;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use BackedEnum;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

/**
 * Writes the activity journal. Called inside the same database transaction as the
 * change it describes, so a change is never saved without its journal entry.
 */
class AuditLogger
{
    public function __construct(private readonly Request $request) {}

    /**
     * @param  array<string, mixed>|null  $changes  Never pass passwords or tokens.
     */
    public function record(
        string $action,
        ?string $subjectType = null,
        ?int $subjectId = null,
        ?string $subjectLabel = null,
        ?array $changes = null,
        ?User $actor = null,
    ): AuditLog {
        $actor ??= Auth::user();
        $console = app()->runningInConsole() && ! app()->runningUnitTests() && $actor === null;

        return AuditLog::create([
            'user_id' => $actor?->id,
            'actor_label' => $actor?->auditLabel() ?? ($console ? 'console' : null),
            'action' => $action,
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'subject_label' => $subjectLabel !== null ? Str::limit($subjectLabel, 250, '…') : null,
            'changes' => $changes,
            'ip_address' => $console ? null : $this->request->ip(),
            'user_agent' => $console ? null : Str::limit((string) $this->request->userAgent(), 250, '…'),
        ]);
    }

    /**
     * Field-by-field difference {field: {old, new}} limited to the given keys.
     *
     * @param  array<string, mixed>  $before
     * @param  array<string, mixed>  $after
     * @param  list<string>  $keys
     * @return array<string, array{old: mixed, new: mixed}>
     */
    public static function diff(array $before, array $after, array $keys): array
    {
        $changes = [];
        foreach ($keys as $key) {
            if (! array_key_exists($key, $after)) {
                continue;
            }
            $old = self::normalize($before[$key] ?? null);
            $new = self::normalize($after[$key]);
            if ($old !== $new) {
                $changes[$key] = ['old' => $old, 'new' => $new];
            }
        }

        return $changes;
    }

    /**
     * Snapshot of the given keys, normalised for JSON (enums → value, floats rounded).
     *
     * @param  array<string, mixed>  $attributes
     * @param  list<string>  $keys
     * @return array<string, mixed>
     */
    public static function snapshot(array $attributes, array $keys): array
    {
        $snapshot = [];
        foreach ($keys as $key) {
            if (array_key_exists($key, $attributes)) {
                $snapshot[$key] = self::normalize($attributes[$key]);
            }
        }

        return $snapshot;
    }

    private static function normalize(mixed $value): mixed
    {
        return match (true) {
            $value instanceof BackedEnum => $value->value,
            is_float($value) => round($value, 7),
            is_numeric($value) && is_string($value) && str_contains($value, '.') => round((float) $value, 7),
            default => $value,
        };
    }
}
