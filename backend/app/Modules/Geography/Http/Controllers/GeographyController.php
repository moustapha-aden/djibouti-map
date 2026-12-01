<?php

namespace App\Modules\Geography\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Http\Requests\ImportGeoJsonRequest;
use App\Modules\Geography\Http\Requests\SearchGeographyRequest;
use App\Modules\Geography\Services\GeographyQueryService;
use App\Modules\Geography\Services\GeoJsonImporter;
use Illuminate\Http\JsonResponse;

class GeographyController extends Controller
{
    public function __construct(private readonly GeographyQueryService $geography) {}

    /** Search regions, districts and neighborhoods by name or code. */
    public function search(SearchGeographyRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->geography->search($request->validated('q'))]);
    }

    /** Data coverage per level: totals, geometries available, data status. */
    public function summary(): JsonResponse
    {
        return response()->json(['data' => $this->geography->summary()]);
    }

    /** Imports a GeoJSON FeatureCollection for a level (all-or-nothing). */
    public function import(ImportGeoJsonRequest $request, GeoLevel $level, GeoJsonImporter $importer): JsonResponse
    {
        $result = $importer->import($level, $request->featureCollection(), $request->importOptions());

        return response()->json(['data' => $result], 201);
    }
}
