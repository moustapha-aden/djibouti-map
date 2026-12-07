<?php

namespace App\Modules\ContestSubmissions\Http\Requests;

use App\Modules\ContestSubmissions\Enums\LocalLanguage;
use App\Modules\ContestSubmissions\Enums\PeopleDeclaration;
use App\Modules\ContestSubmissions\Enums\SubmissionCategory;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * A photo sent from the capture page (multipart), or a correction (photo optional).
 * The photo was taken in the page (camera, no gallery) and re-encoded as JPEG on the phone.
 */
class SubmissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestParticipate) ?? false;
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        $correction = $this->routeIs('api.v1.contest.submissions.correct');
        $required = $correction ? 'sometimes' : 'required';
        // A new shot always comes with its position and time.
        $withShot = $correction ? 'required_with:photo' : 'required';

        return [
            'client_uuid' => [$correction ? 'prohibited' : 'required', 'uuid'],
            'category' => [$required, Rule::enum(SubmissionCategory::class)],
            'title' => [$required, 'string', 'min:3', 'max:120'],
            // Checked against the reserved commune by SubmissionService.
            'neighborhood_id' => ['sometimes', 'nullable', 'integer'],
            'local_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'local_language' => ['sometimes', 'nullable', 'required_with:local_name', Rule::enum(LocalLanguage::class)],
            'story' => [$required, 'string', 'min:30', 'max:3000'],
            'people_declaration' => [$required, Rule::enum(PeopleDeclaration::class)],
            'photo' => [$correction ? 'sometimes' : 'required', 'file', 'mimetypes:image/jpeg', 'max:8192', 'dimensions:max_width=4000,max_height=4000'],
            'longitude' => [$withShot, 'numeric', 'between:-180,180'],
            'latitude' => [$withShot, 'numeric', 'between:-90,90'],
            'accuracy_m' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:10000'],
            // Offline photos may be sent days later, never from the future.
            'captured_at' => [$withShot, 'date', 'before_or_equal:'.now()->addMinutes(5)->toIso8601String(), 'after:'.now()->subDays(30)->toIso8601String()],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'story.min' => 'Le récit doit faire au moins 30 caractères : raconte l\'histoire du lieu.',
            'photo.mimetypes' => 'La photo doit être prise avec l\'application (format JPEG).',
            'captured_at.after' => 'Cette photo date de plus de 30 jours : elle ne peut plus être envoyée.',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'category' => 'catégorie',
            'title' => 'titre',
            'neighborhood_id' => 'quartier',
            'local_name' => 'nom local',
            'local_language' => 'langue du nom local',
            'story' => 'récit',
            'people_declaration' => 'déclaration sur les personnes',
            'photo' => 'photo',
            'captured_at' => 'heure de prise de vue',
        ];
    }
}
