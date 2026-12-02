<?php

namespace App\Modules\Addressing\Services;

use App\Models\User;
use App\Modules\Addressing\Enums\AddressStatus;
use App\Modules\Addressing\Models\Address;
use App\Modules\Addressing\Support\AddressingAccess;
use App\Modules\Geography\Support\LikePattern;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Expression;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

final class AddressService
{
    private const PHOTO_DISK = 'local';

    private const PHOTO_DIRECTORY = 'addresses';

    /**
     * Addresses visible to the user: validated ones for everybody, plus every proposal for
     * managers, plus their own proposals for field agents.
     *
     * @param  array{status?: string|null, street_id?: int|null, q?: string|null, mine?: bool}  $filters
     * @return LengthAwarePaginator<int, Address>
     */
    public function paginate(?User $user, array $filters, int $perPage): LengthAwarePaginator
    {
        return $this->visibleTo($user)
            ->when($filters['status'] ?? null, fn (Builder $query, string $status) => $query->where('addresses.status', $status))
            ->when($filters['street_id'] ?? null, fn (Builder $query, int $streetId) => $query->where('addresses.street_id', $streetId))
            ->when(($filters['mine'] ?? false) && $user !== null, fn (Builder $query) => $query->where('addresses.surveyed_by', $user?->id))
            ->when($filters['q'] ?? null, fn (Builder $query, string $search) => $query->where(
                fn (Builder $query) => $query->whereLike('addresses.number', LikePattern::contains($search))
                    ->orWhereHas('street', fn (Builder $street) => $street->whereLike('name', LikePattern::contains($search))),
            ))
            ->orderByDesc('addresses.surveyed_at')
            ->orderByDesc('addresses.id')
            ->paginate($perPage);
    }

    /** Address with coordinates and containing areas; 404 when the user may not see it. */
    public function find(int $id, ?User $user = null, bool $checkVisibility = false): Address
    {
        $query = $checkVisibility ? $this->visibleTo($user) : $this->baseQuery();

        return $query->withAreas()->findOrFail($id);
    }

    /**
     * New proposal from the field. Idempotent on `client_uuid`: a phone that sends the same
     * survey twice (lost connection) gets the existing address back.
     *
     * @param  array<string, mixed>  $attributes  Validated attributes, with `longitude` and `latitude`.
     * @return array{Address, bool} The address and whether it was created now.
     */
    public function propose(array $attributes, User $surveyor, ?UploadedFile $photo): array
    {
        $existing = Address::query()->where('client_uuid', $attributes['client_uuid'])->first();
        if ($existing !== null) {
            if ($existing->surveyed_by !== $surveyor->id) {
                throw ValidationException::withMessages(['client_uuid' => 'Cet identifiant de relevé est déjà utilisé.']);
            }

            return [$this->find($existing->id), false];
        }

        $address = new Address($attributes);
        $address->client_uuid = $attributes['client_uuid'];
        $address->status = AddressStatus::Proposed;
        $address->surveyed_at = $attributes['surveyed_at'] ?? now();
        $address->surveyed_by = $surveyor->id;
        $address->forceFill(['location' => $this->point($attributes['longitude'], $attributes['latitude'])]);
        if ($photo !== null) {
            $address->photo_path = $this->storePhoto($photo, $attributes['client_uuid']);
        }
        $address->save();

        return [$this->find($address->id), true];
    }

    /**
     * Correction. A rejected address corrected by its author goes back to "proposed".
     *
     * @param  array<string, mixed>  $attributes
     */
    public function update(Address $address, array $attributes, User $editor): Address
    {
        $address->fill($attributes);
        if (isset($attributes['longitude'], $attributes['latitude'])) {
            $address->forceFill(['location' => $this->point($attributes['longitude'], $attributes['latitude'])]);
        }
        if ($address->status === AddressStatus::Rejected && ! AddressingAccess::canValidate($editor)) {
            $address->status = AddressStatus::Proposed;
            $address->rejection_reason = null;
        }
        $this->saveWithUniqueNumber($address);

        return $this->find($address->id);
    }

    /**
     * @throws ValidationException when the street or the number is missing, or already validated.
     */
    public function validate(Address $address, User $validator): Address
    {
        $errors = [];
        if ($address->street_id === null) {
            $errors['street_id'] = 'Rattachez l\'adresse à une rue avant de la valider.';
        }
        if ($address->number === null || trim($address->number) === '') {
            $errors['number'] = 'Indiquez le numéro avant de valider l\'adresse.';
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        $address->status = AddressStatus::Validated;
        $address->rejection_reason = null;
        $address->validated_by = $validator->id;
        $address->validated_at = now();
        $this->saveWithUniqueNumber($address);

        return $this->find($address->id);
    }

    public function reject(Address $address, string $reason, User $validator): Address
    {
        $address->status = AddressStatus::Rejected;
        $address->rejection_reason = $reason;
        $address->validated_by = $validator->id;
        $address->validated_at = now();
        $address->save();

        return $this->find($address->id);
    }

    public function delete(Address $address): void
    {
        $photo = $address->photo_path;
        $address->delete();
        if ($photo !== null) {
            // The file goes only once the row deletion is committed.
            DB::afterCommit(fn () => Storage::disk(self::PHOTO_DISK)->delete($photo));
        }
    }

    public function photoPath(Address $address): ?string
    {
        return $address->photo_path !== null && Storage::disk(self::PHOTO_DISK)->exists($address->photo_path)
            ? Storage::disk(self::PHOTO_DISK)->path($address->photo_path)
            : null;
    }

    /**
     * Validated addresses as GeoJSON points for the public map (no photo, no agent).
     *
     * @return array{type: string, features: list<array<string, mixed>>}
     */
    public function featureCollection(): array
    {
        $rows = DB::table('addresses')
            ->leftJoin('streets', 'streets.id', '=', 'addresses.street_id')
            ->where('addresses.status', AddressStatus::Validated->value)
            ->selectRaw('addresses.id, addresses.number, streets.name AS street, ST_X(addresses.location) AS lng, ST_Y(addresses.location) AS lat')
            ->orderBy('addresses.id')
            ->get();

        return [
            'type' => 'FeatureCollection',
            'features' => $rows->map(fn (object $row): array => [
                'type' => 'Feature',
                'id' => $row->id,
                'geometry' => ['type' => 'Point', 'coordinates' => [(float) $row->lng, (float) $row->lat]],
                'properties' => ['id' => $row->id, 'number' => $row->number, 'street' => $row->street, 'label' => self::label($row->number, $row->street)],
            ])->all(),
        ];
    }

    public static function label(?string $number, ?string $street): ?string
    {
        $label = trim(($number ?? '').' '.($street ?? ''));

        return $label === '' ? null : $label;
    }

    /**
     * @return Builder<Address>
     */
    private function baseQuery(): Builder
    {
        return Address::query()->withCoordinates()->with(['street:id,name,code,status', 'surveyor:id,name', 'validator:id,name']);
    }

    /**
     * @return Builder<Address>
     */
    private function visibleTo(?User $user): Builder
    {
        return $this->baseQuery()->when(! AddressingAccess::canValidate($user), fn (Builder $query) => $query->where(
            fn (Builder $query) => $query->where('addresses.status', AddressStatus::Validated->value)
                ->when($user !== null, fn (Builder $query) => $query->orWhere('addresses.surveyed_by', $user?->id)),
        ));
    }

    /**
     * @throws ValidationException when the number is already validated in the street.
     */
    private function saveWithUniqueNumber(Address $address): void
    {
        try {
            DB::transaction(fn () => $address->save());
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['number' => 'Ce numéro est déjà attribué à une adresse validée de cette rue.']);
        }
    }

    private function storePhoto(UploadedFile $photo, string $clientUuid): string
    {
        $extension = $photo->guessExtension() ?: 'jpg';

        return $photo->storeAs(self::PHOTO_DIRECTORY, "{$clientUuid}.{$extension}", self::PHOTO_DISK);
    }

    private function point(float|int|string $longitude, float|int|string $latitude): Expression
    {
        return DB::raw(sprintf('ST_SetSRID(ST_MakePoint(%.8F, %.8F), 4326)', (float) $longitude, (float) $latitude));
    }
}
