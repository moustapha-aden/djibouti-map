<?php

namespace App\Modules\ContestJudging\Http\Requests;

use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;

/** Three whole marks from 0 to 10 (question Q11: no half points). */
class ScoreRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestJudge) ?? false;
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'photo_quality' => ['required', 'integer', 'between:0,10'],
            'heritage_interest' => ['required', 'integer', 'between:0,10'],
            'story_quality' => ['required', 'integer', 'between:0,10'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['photo_quality' => 'qualité de la photo', 'heritage_interest' => 'intérêt patrimonial', 'story_quality' => 'qualité du récit'];
    }
}
