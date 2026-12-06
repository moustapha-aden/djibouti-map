<?php

namespace App\Modules\ContestTerritory\Http\Requests;

use App\Modules\ContestTerritory\Enums\SectorStatus;
use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Moves a sector one step: draft ⇄ pending_commune ⇄ published.
 */
class ChangeSectorStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestMap) ?? false;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return ['status' => ['required', Rule::enum(SectorStatus::class)]];
    }

    /**
     * @return array<int, \Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('status')) {
                    return;
                }
                /** @var Sector $sector */
                $sector = $this->route('sector');
                $next = SectorStatus::from((string) $this->input('status'));
                if (! $sector->status->canMoveTo($next)) {
                    $validator->errors()->add('status', "Passage impossible de « {$sector->status->label()} » à « {$next->label()} » : un secteur avance ou recule d'une étape à la fois.");
                }
            },
        ];
    }

    public function nextStatus(): SectorStatus
    {
        return SectorStatus::from((string) $this->validated('status'));
    }
}
