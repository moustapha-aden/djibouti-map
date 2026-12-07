<?php

namespace App\Modules\ContestSubmissions\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\ContestCore\Support\CsvExport;
use App\Modules\ContestSubmissions\Http\Requests\AdminSubmissionFilterRequest;
use App\Modules\ContestSubmissions\Http\Requests\WithdrawSubmissionRequest;
use App\Modules\ContestSubmissions\Http\Resources\AdminSubmissionResource;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestSubmissions\Services\SubmissionAdminService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Photo library of the administrators: list, CSV export, withdrawal and reinstatement. */
class SubmissionAdminController extends Controller
{
    public function __construct(private readonly SubmissionAdminService $library) {}

    public function index(AdminSubmissionFilterRequest $request): AnonymousResourceCollection
    {
        $filters = $request->filters();

        return AdminSubmissionResource::collection($this->library->library($filters, (int) ($request->validated('per_page') ?? 24)))
            ->additional(['meta' => ['counts' => $this->library->counts($filters)]]);
    }

    public function export(AdminSubmissionFilterRequest $request): StreamedResponse
    {
        $rows = (function () use ($request): \Generator {
            foreach ($this->library->export($request->filters()) as $submission) {
                $participant = $submission->participant;
                yield [
                    $submission->id,
                    $submission->title,
                    $submission->category->label(),
                    $submission->status->label(),
                    $submission->commune?->city?->display_name ?? '',
                    $submission->commune?->journalLabel() ?? '',
                    $submission->neighborhood?->name ?? '',
                    $participant?->pseudonym ?? '',
                    $participant?->fullName() ?? '',
                    $participant?->isMinor() ? 'Oui' : 'Non',
                    $participant?->school?->name ?? '',
                    $submission->team?->name ?? '',
                    $submission->currentRevision?->received_at->format('Y-m-d H:i') ?? '',
                    $submission->scores_avg_total !== null ? round((float) $submission->scores_avg_total, 2) : '',
                    (int) $submission->scores_count,
                    $submission->refusal_reason?->label() ?? $submission->withdrawn_reason ?? '',
                ];
            }
        })();

        return CsvExport::stream('phototheque-concours-'.now()->format('Ymd-Hi').'.csv',
            ['N°', 'Titre', 'Catégorie', 'Statut', 'Ville', 'Commune', 'Quartier', 'Pseudonyme', 'Nom', 'Mineur', 'Établissement', 'Équipe', 'Reçue le', 'Note moyenne (/30)', 'Notes', 'Raison (refus ou retrait)'],
            $rows);
    }

    public function withdraw(WithdrawSubmissionRequest $request, Submission $submission): AdminSubmissionResource
    {
        $this->library->withdraw($submission, $request->validated('reason'), $request->user());

        return $this->fresh($submission);
    }

    public function reinstate(Request $request, Submission $submission): AdminSubmissionResource
    {
        $this->library->reinstate($submission, $request->user());

        return $this->fresh($submission);
    }

    private function fresh(Submission $submission): AdminSubmissionResource
    {
        return new AdminSubmissionResource(
            Submission::query()->with(SubmissionAdminService::RELATIONS)->withAvg('scores', 'total')->withCount('scores')->findOrFail($submission->id)
        );
    }
}
