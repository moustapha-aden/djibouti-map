<?php

namespace App\Modules\ContestCore\Models;

use App\Modules\ContestCore\Enums\ContestSettingKey;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * Value of a contest setting overriding its default (see ContestSettingKey).
 *
 * @property ContestSettingKey $key
 * @property mixed $value
 * @property int|null $updated_by
 * @property Carbon $updated_at
 */
#[Fillable(['key', 'value', 'updated_by'])]
class ContestSetting extends Model
{
    protected $primaryKey = 'key';

    protected $keyType = 'string';

    public $incrementing = false;

    /** Only updated_at is kept (no created_at). */
    public const CREATED_AT = null;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'key' => ContestSettingKey::class,
            'value' => 'json',
            'updated_at' => 'datetime',
        ];
    }
}
