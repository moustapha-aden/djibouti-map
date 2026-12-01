<?php

namespace Tests\Feature\Geography;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * PostGIS column types, SRID and spatial indexes.
 */
class SpatialSchemaTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, array{string}>
     */
    public static function tables(): array
    {
        return ['regions' => ['regions'], 'districts' => ['districts'], 'neighborhoods' => ['neighborhoods']];
    }

    #[DataProvider('tables')]
    public function test_geometry_column_is_a_multipolygon_in_srid_4326(string $table): void
    {
        $column = DB::selectOne(
            'SELECT type, srid FROM geometry_columns WHERE f_table_name = ? AND f_geometry_column = ?',
            [$table, 'geometry'],
        );

        $this->assertNotNull($column);
        $this->assertSame('MULTIPOLYGON', $column->type);
        $this->assertSame(4326, $column->srid);
    }

    #[DataProvider('tables')]
    public function test_geometry_column_has_a_gist_spatial_index(string $table): void
    {
        $index = DB::selectOne(
            "SELECT indexdef FROM pg_indexes WHERE tablename = ? AND indexdef ILIKE '%USING gist (geometry)%'",
            [$table],
        );

        $this->assertNotNull($index, "No GIST index on {$table}.geometry");
    }

    #[DataProvider('tables')]
    public function test_spatial_queries_use_the_index(string $table): void
    {
        DB::statement('SET LOCAL enable_seqscan = off');
        $plan = collect(DB::select(
            "EXPLAIN SELECT id FROM {$table} WHERE geometry && ST_MakeEnvelope(43, 11.5, 43.2, 11.7, 4326)"
        ))->pluck('QUERY PLAN')->implode("\n");

        $this->assertStringContainsString('geometry_spatialindex', $plan);
    }
}
