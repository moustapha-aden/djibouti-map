<?php

namespace App\Modules\Addressing\Http\Requests;

use App\Modules\Addressing\Support\AddressingAccess;
use Illuminate\Foundation\Http\FormRequest;

class RejectAddressRequest extends FormRequest
{
    public function authorize(): bool
    {
        return AddressingAccess::canValidate($this->user());
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['reason.required' => 'Indiquez le motif du rejet : l\'agent en a besoin pour corriger.'];
    }
}
