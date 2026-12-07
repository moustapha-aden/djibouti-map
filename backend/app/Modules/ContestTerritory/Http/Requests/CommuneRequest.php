<?php

namespace App\Modules\ContestTerritory\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Places and opening of a contest commune (authorization: route middleware contest-map). */
class CommuneRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'capacity' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'is_open' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['capacity' => 'nombre de places', 'is_open' => 'ouverture'];
    }
}
