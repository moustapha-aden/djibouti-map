<?php

namespace App\Modules\Geography\Http\Requests;

use App\Modules\Users\Support\DataAccess;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;
use JsonException;

class ImportGeoJsonRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Imports create "imported" data (never official): managers and administrators.
        return DataAccess::denialReason($this->user()) === null;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'max:20480', 'extensions:geojson,json'],
            'source' => ['required', 'string', 'max:255'],
            'name_property' => ['sometimes', 'string', 'max:100'],
            'code_property' => ['sometimes', 'string', 'max:100'],
            'parent_code_property' => ['sometimes', 'string', 'max:100'],
            'description_property' => ['sometimes', 'nullable', 'string', 'max:100'],
        ];
    }

    /**
     * @return array<string, mixed>
     *
     * @throws ValidationException
     */
    public function featureCollection(): array
    {
        try {
            $data = json_decode($this->file('file')->getContent(), true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw ValidationException::withMessages(['file' => 'Le fichier n\'est pas un JSON valide.']);
        }

        if (! is_array($data)) {
            throw ValidationException::withMessages(['file' => 'Le fichier doit être une FeatureCollection GeoJSON.']);
        }

        return $data;
    }

    /**
     * @return array{source: string, name_property?: string, code_property?: string, parent_code_property?: string, description_property?: string|null}
     */
    public function importOptions(): array
    {
        return $this->safe()->except('file');
    }
}
