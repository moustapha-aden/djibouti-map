<?php

namespace App\Modules\ContestCore\Http\Requests;

use App\Modules\ContestCore\Support\PhoneNumber;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * Participant login: a Djibouti mobile number, then (verify) the 6-digit SMS code.
 * Public: anyone may ask for a code; the rate limiter caps the SMS sent.
 */
class PhoneCodeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'phone' => ['required', 'string', 'max:25'],
            'code' => [$this->routeIs('api.v1.contest.auth.verify') ? 'required' : 'prohibited', 'string', 'digits:6'],
        ];
    }

    /**
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if (! $validator->errors()->has('phone') && $this->phone() === null) {
                    $validator->errors()->add('phone', 'Saisissez un numéro de mobile djiboutien : 8 chiffres commençant par 77, par exemple 77 12 34 56.');
                }
            },
        ];
    }

    /** E.164 number (+25377123456). */
    public function phone(): ?string
    {
        return PhoneNumber::normalize((string) $this->input('phone'));
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['phone' => 'numéro de téléphone', 'code' => 'code'];
    }
}
