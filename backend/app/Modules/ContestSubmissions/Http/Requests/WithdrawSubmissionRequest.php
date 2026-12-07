<?php

namespace App\Modules\ContestSubmissions\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/** Withdrawal of a photo: the reason is mandatory (it is kept and journaled). */
class WithdrawSubmissionRequest extends FormRequest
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
            'reason' => ['required', 'string', 'min:3', 'max:255'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'reason.required' => 'Indiquez la raison du retrait.',
            'reason.min' => 'La raison doit compter au moins 3 caractères.',
            'reason.max' => 'La raison ne doit pas dépasser 255 caractères.',
        ];
    }
}
