<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Enums\ContestSettingKey;
use App\Modules\ContestCore\Models\ContestSetting;
use App\Modules\ContestJudging\Services\JudgingService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Reads and changes the contest settings. A setting without stored value has its default.
 */
class ContestSettings
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function get(ContestSettingKey $key): int|bool|string|null
    {
        $stored = ContestSetting::query()->find($key->value);

        return $stored === null ? $key->default() : $key->cast($stored->value);
    }

    public function gpsToleranceMeters(): int
    {
        return (int) $this->get(ContestSettingKey::GpsToleranceM);
    }

    public function maxPhotosPerParticipant(): int
    {
        return (int) $this->get(ContestSettingKey::MaxPhotosPerParticipant);
    }

    public function isJudgingOpen(): bool
    {
        return (bool) $this->get(ContestSettingKey::JudgingOpen);
    }

    public function maxTeamMembers(): int
    {
        return (int) $this->get(ContestSettingKey::MaxTeamMembers);
    }

    public function majorityAge(): int
    {
        return (int) $this->get(ContestSettingKey::MajorityAge);
    }

    public function judgingOpen(): bool
    {
        return (bool) $this->get(ContestSettingKey::JudgingOpen);
    }

    public function minScoresPerPhoto(): int
    {
        return (int) $this->get(ContestSettingKey::MinScoresPerPhoto);
    }

    /** Version of the rules accepted at registration; "provisoire" until the organisers publish one. */
    public function rulesVersion(): string
    {
        return (string) ($this->get(ContestSettingKey::RulesVersion) ?? 'provisoire');
    }

    /**
     * Every setting with its current value.
     *
     * @return array<string, int|bool|string|null>
     */
    public function all(): array
    {
        $stored = ContestSetting::query()->get()->keyBy(fn (ContestSetting $setting): string => $setting->key->value);

        $values = [];
        foreach (ContestSettingKey::cases() as $key) {
            $setting = $stored->get($key->value);
            $values[$key->value] = $setting === null ? $key->default() : $key->cast($setting->value);
        }

        return $values;
    }

    /**
     * Stores the given values (validated input keyed by setting) and journals the changes,
     * in one transaction.
     *
     * @param  array<string, mixed>  $values
     * @return array<string, array{old: mixed, new: mixed}> The changes actually made.
     */
    public function update(array $values, User $actor): array
    {
        return DB::transaction(function () use ($values, $actor): array {
            $before = $this->all();
            $after = $before;
            $this->ensureJudgingCanClose($before, $values);

            foreach ($values as $name => $value) {
                $key = ContestSettingKey::from($name);
                $after[$key->value] = $key->cast($value);
                if ($after[$key->value] === $before[$key->value]) {
                    continue;
                }
                ContestSetting::query()->updateOrCreate(
                    ['key' => $key->value],
                    ['value' => $after[$key->value], 'updated_by' => $actor->id],
                );
            }

            $changes = AuditLogger::diff($before, $after, array_keys($values));
            if ($changes !== []) {
                $this->audit->record('contest_settings_updated', 'contest_settings', null, 'Paramètres du concours', $changes, $actor);
            }

            return $changes;
        });
    }

    /**
     * Question Q10: judging cannot be closed while a validated photo has fewer scores than the
     * minimum (taken from the new values when they change it too).
     *
     * @param  array<string, int|bool|string|null>  $before
     * @param  array<string, mixed>  $values
     */
    private function ensureJudgingCanClose(array $before, array $values): void
    {
        $key = ContestSettingKey::JudgingOpen->value;
        if (! array_key_exists($key, $values) || ! $before[$key] || ContestSettingKey::JudgingOpen->cast($values[$key])) {
            return;
        }
        $minimum = array_key_exists(ContestSettingKey::MinScoresPerPhoto->value, $values)
            ? (int) $values[ContestSettingKey::MinScoresPerPhoto->value]
            : (int) $before[ContestSettingKey::MinScoresPerPhoto->value];
        $missing = JudgingService::photosBelowMinimum($minimum);
        if ($missing > 0) {
            throw ValidationException::withMessages([
                $key => "Impossible de clore la notation : {$missing} photo(s) validée(s) ont moins de {$minimum} note(s).",
            ]);
        }
    }
}
