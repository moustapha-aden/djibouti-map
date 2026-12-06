<?php

namespace App\Modules\ContestSubmissions\Http\Requests;

use App\Modules\ContestSubmissions\Enums\ModerationDecision;
use App\Modules\ContestSubmissions\Enums\ModerationReason;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Decision of a moderator. `revision` is the shot the moderator looked at: if the photo was
 * corrected in the meantime, the decision is refused (409).
 */
class ModerationDecisionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestModerate) ?? false;
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'revision' => ['required', 'integer', 'min:1'],
            'decision' => ['required', Rule::enum(ModerationDecision::class)],
            'reason_code' => ['nullable', 'required_unless:decision,validated', 'prohibited_if:decision,validated', Rule::enum(ModerationReason::class)],
            'message' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * The reason must belong to the decision; « Autre motif » needs a message.
     *
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $decision = ModerationDecision::tryFrom((string) $this->input('decision'));
                $reason = ModerationReason::tryFrom((string) $this->input('reason_code'));
                if ($decision === null || $reason === null) {
                    return;
                }
                if ($reason->decision() !== $decision) {
                    $validator->errors()->add('reason_code', 'Ce motif ne correspond pas à la décision choisie.');
                }
                if ($reason->needsMessage() && trim((string) $this->input('message')) === '') {
                    $validator->errors()->add('message', 'Expliquez le motif dans le message.');
                }
            },
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['decision' => 'décision', 'reason_code' => 'motif', 'message' => 'message', 'revision' => 'version'];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['reason_code.required_unless' => 'Choisissez un motif.'];
    }
}
