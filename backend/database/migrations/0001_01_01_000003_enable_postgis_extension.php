<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Enable PostGIS. Skipped on non-PostgreSQL connections (e.g. the SQLite test database).
     */
    public function up(): void
    {
        if (DB::connection($this->getConnection())->getDriverName() !== 'pgsql') {
            return;
        }

        DB::connection($this->getConnection())->statement('CREATE EXTENSION IF NOT EXISTS postgis');
    }

    /**
     * Without CASCADE: fails safely if spatial columns still depend on PostGIS.
     */
    public function down(): void
    {
        if (DB::connection($this->getConnection())->getDriverName() !== 'pgsql') {
            return;
        }

        DB::connection($this->getConnection())->statement('DROP EXTENSION IF EXISTS postgis');
    }
};
