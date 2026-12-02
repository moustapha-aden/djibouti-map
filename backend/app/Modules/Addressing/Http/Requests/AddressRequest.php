<?php

namespace App\Modules\Addressing\Http\Requests;

use App\Modules\Addressing\Models\Address;
use App\Modules\Addressing\Support\AddressingAccess;
use App\Modules\Geography\Services\GeometryValidator;
use App\Modules\Users\Enums\Permission;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Field survey (POST, multipart with an optional photo) and correction (PATCH) of an address.
 * The status is never taken from the request: validation has its own endpoint.
 */
class AddressRequest extends FormRequest
{
    private string $denialReason = 'Votre rôle ne permet pas de relever des adresses.';

    private function address(): ?Address
    {
        $address = $this->route('address');

        return $address instanceof Address ? $address : null;
    }

    public function authorize(): bool
    {
        $user = $this->user();
        if ($user === null || ! ($user->hasPermission(Permission::CollectAddresses) || $user->hasPermission(Permission::ValidateAddresses))) {
            return false;
        }
        if ($address = $this->address()) {
            $reason = AddressingAccess::changeDenial($user, $address);
            $this->denialReason = $reason ?? $this->denialReason;

            return $reason === null;
        }

        return true;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException($this->denialReason);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        [$west, $south, $east, $north] = GeometryValidator::DJIBOUTI_ENVELOPE;
        $creating = $this->address() === null;
        $presence = $creating ? 'required' : 'sometimes';

        return [
            'client_uuid' => $creating ? ['required', 'uuid'] : ['prohibited'],
            'street_id' => ['nullable', 'integer', 'exists:streets,id'],
            // "12", "12 bis", "12B", "120-2"…
            'number' => ['nullable', 'string', 'max:20', 'regex:/^[0-9A-Za-z][0-9A-Za-z .\/-]*$/'],
            'longitude' => [$presence, 'numeric', "between:{$west},{$east}", 'required_with:latitude'],
            'latitude' => [$presence, 'numeric', "between:{$south},{$north}", 'required_with:longitude'],
            'accuracy_m' => ['nullable', 'numeric', 'min:0', 'max:10000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'surveyed_at' => $creating ? ['nullable', 'date', 'before_or_equal:now'] : ['prohibited'],
            'photo' => $creating ? ['nullable', 'image', 'mimes:jpeg,png,webp', 'max:5120'] : ['prohibited'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'number.regex' => 'Numéro invalide : chiffres et lettres (ex. « 12 », « 12 bis »).',
            'longitude.between' => 'Le point est hors de Djibouti (longitude).',
            'latitude.between' => 'Le point est hors de Djibouti (latitude).',
            'photo.max' => 'La photo dépasse 5 Mo.',
        ];
    }
}
