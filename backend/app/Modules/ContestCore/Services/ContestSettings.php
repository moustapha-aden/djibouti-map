<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Enums\ContestSettingKey;
use App\Modules\ContestCore\Models\ContestSetting;
use Illuminate\Support\Facades\DB;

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
}
