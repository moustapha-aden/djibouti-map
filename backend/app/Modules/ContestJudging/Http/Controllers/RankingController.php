<?php

namespace App\Modules\ContestJudging\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\ContestCore\Support\CsvExport;
use App\Modules\ContestJudging\Services\RankingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Ranking and podium (administrators). */
class RankingController extends Controller
{
    public function __construct(private readonly RankingService $ranking) {}

    public function index(Request $request): JsonResponse
    {
        $result = $this->ranking->ranking($this->cityId($request));

        return response()->json(['data' => $result['groups'], 'meta' => $result['meta']]);
    }

    public function export(Request $request): StreamedResponse
    {
        $groups = $this->ranking->ranking($this->cityId($request))['groups'];

        return CsvExport::stream('classement-concours-'.now()->format('Ymd-Hi').'.csv',
            ['Rang', 'Groupe', 'Type', 'Pseudonyme', 'Ville', 'Établissement', 'Communes', 'Meilleure photo (/30)', 'Deuxième photo (/30)', 'Photos validées', 'Photos notées', 'Titre de la meilleure photo'],
            array_map(fn (array $group): array => [
                $group['rank'] ?? '—',
                $group['name'],
                $group['type'] === 'team' ? 'Équipe' : 'Participant seul',
                $group['pseudonym'] ?? '',
                $group['city'],
                $group['school'] ?? '',
                implode(', ', $group['communes']),
                $group['best'] ?? '',
                $group['second'] ?? '',
                $group['photos'],
                $group['scored_photos'],
                $group['best_photo']['title'] ?? '',
            ], $groups),
        );
    }

    private function cityId(Request $request): ?int
    {
        $filters = $request->validate(['city_id' => ['sometimes', 'nullable', 'integer']]);

        return isset($filters['city_id']) ? (int) $filters['city_id'] : null;
    }
}
