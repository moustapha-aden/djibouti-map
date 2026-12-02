<?php

namespace App\Modules\Addressing\Http\Resources;

use App\Modules\Addressing\Models\Address;
use App\Modules\Addressing\Services\AddressService;
use App\Modules\Addressing\Support\AddressingAccess;
use App\Modules\Geography\Enums\GeoLevel;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public fields for everybody; field details (agent, photo, notes, accuracy) for staff only.
 *
 * @mixin Address
 */
class AddressResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $staff = AddressingAccess::canValidate($user) || AddressingAccess::isOwner($user, $this->resource);
        $areas = [];
        foreach (GeoLevel::cases() as $level) {
            $ref = $this->getAttribute("{$level->value}_ref");
            if ($ref !== null || array_key_exists("{$level->value}_ref", $this->getAttributes())) {
                $areas[$level->value] = $ref !== null ? json_decode((string) $ref, true) : null;
            }
        }

        return [
            'id' => $this->id,
            'label' => AddressService::label($this->number, $this->street?->name),
            'number' => $this->number,
            'street' => $this->street ? ['id' => $this->street->id, 'name' => $this->street->name, 'code' => $this->street->code] : null,
            'location' => ['longitude' => (float) $this->longitude, 'latitude' => (float) $this->latitude],
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'areas' => $this->when($areas !== [], $areas),
            'validated_at' => $this->validated_at?->toIso8601String(),
            $this->mergeWhen($staff, fn () => [
                'client_uuid' => $this->client_uuid,
                'accuracy_m' => $this->accuracy_m,
                'notes' => $this->notes,
                'rejection_reason' => $this->rejection_reason,
                'has_photo' => $this->photo_path !== null,
                'surveyed_at' => $this->surveyed_at->toIso8601String(),
                'surveyed_by' => $this->surveyor ? ['id' => $this->surveyor->id, 'name' => $this->surveyor->name] : null,
                'validated_by' => $this->validator ? ['id' => $this->validator->id, 'name' => $this->validator->name] : null,
                'can_edit' => AddressingAccess::changeDenial($user, $this->resource) === null,
            ]),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
