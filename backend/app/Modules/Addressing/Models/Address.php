<?php

namespace App\Modules\Addressing\Models;

use App\Models\User;
use App\Modules\Addressing\Enums\AddressStatus;
use App\Modules\Addressing\Services\AddressService;
use App\Modules\Geography\Enums\GeoLevel;
use Database\Factories\AddressFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Door point of a building, surveyed in the field. The raw `location` point is read through
 * withCoordinates (longitude / latitude) and written by AddressService.
 *
 * @property int $id
 * @property string $client_uuid
 * @property int|null $street_id
 * @property string|null $number
 * @property float|null $accuracy_m
 * @property AddressStatus $status
 * @property string|null $rejection_reason
 * @property string|null $notes
 * @property string|null $photo_path
 * @property Carbon $surveyed_at
 * @property int|null $surveyed_by
 * @property int|null $validated_by
 * @property Carbon|null $validated_at
 * @property float|null $longitude
 * @property float|null $latitude
 */
#[Fillable(['street_id', 'number', 'accuracy_m', 'notes'])]
#[Hidden(['location', 'photo_path'])]
#[UseFactory(AddressFactory::class)]
class Address extends Model
{
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => AddressStatus::class,
            'accuracy_m' => 'float',
            'surveyed_at' => 'datetime',
            'validated_at' => 'datetime',
            'longitude' => 'float',
            'latitude' => 'float',
        ];
    }

    /**
     * @return BelongsTo<Street, $this>
     */
    public function street(): BelongsTo
    {
        return $this->belongsTo(Street::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function surveyor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'surveyed_by');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by');
    }

    /** "12 Rue de Venise", or "Adresse n° 5" while the number or the street is unknown. */
    public function journalLabel(): string
    {
        return AddressService::label($this->number, $this->street?->name) ?? "Adresse n° {$this->id}";
    }

    /** Columns without the raw point, plus its longitude / latitude. */
    #[Scope]
    protected function withCoordinates(Builder $query): void
    {
        $columns = ['id', 'client_uuid', 'street_id', 'number', 'accuracy_m', 'status', 'rejection_reason', 'notes', 'photo_path',
            'surveyed_at', 'surveyed_by', 'validated_by', 'validated_at', 'created_at', 'updated_at'];

        $query
            ->select(array_map(fn (string $column): string => "addresses.{$column}", $columns))
            ->selectRaw('ST_X(addresses.location) AS longitude, ST_Y(addresses.location) AS latitude');
    }

    /**
     * Neighborhood, district and region containing the door, computed from the current
     * boundaries (never stored): the smallest containing area wins.
     */
    #[Scope]
    protected function withAreas(Builder $query): void
    {
        foreach (GeoLevel::cases() as $level) {
            $table = $level->table();
            $query->selectRaw(
                "(SELECT json_build_object('id', area.id, 'name', area.name, 'code', area.code)
                  FROM {$table} AS area
                  WHERE area.geometry IS NOT NULL AND ST_Covers(area.geometry, addresses.location)
                  ORDER BY ST_Area(area.geometry) LIMIT 1) AS {$level->value}_ref"
            );
        }
    }
}
