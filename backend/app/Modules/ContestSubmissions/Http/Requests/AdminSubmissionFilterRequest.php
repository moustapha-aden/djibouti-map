<?php

namespace App\Modules\ContestSubmissions\Http\Requests;

use App\Modules\ContestSubmissions\Enums\SubmissionCategory;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Filters of the photo library (administrators). */
class AdminSubmissionFilterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'status' => ['nullable', Rule::enum(SubmissionStatus::class)],
            'category' => ['nullable', Rule::enum(SubmissionCategory::class)],
            'city_id' => ['nullable', 'integer', 'min:1'],
            'commune_id' => ['nullable', 'integer', 'min:1'],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:6', 'max:100'],
        ];
    }

    /**
     * @return array{status: string|null, category: string|null, city_id: int|null, commune_id: int|null, q: string|null}
     */
    public function filters(): array
    {
        return [
            'status' => $this->validated('status'),
            'category' => $this->validated('category'),
            'city_id' => $this->validated('city_id') !== null ? (int) $this->validated('city_id') : null,
            'commune_id' => $this->validated('commune_id') !== null ? (int) $this->validated('commune_id') : null,
            'q' => $this->validated('q'),
        ];
    }
}
