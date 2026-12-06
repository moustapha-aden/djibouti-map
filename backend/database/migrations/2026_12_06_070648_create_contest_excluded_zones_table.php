<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Excluded zones of the contest (airport, port, military sites…): any photo taken inside is
 * refused, whatever the sector. Drawn by the cartographers; not shown to the public.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_excluded_zones', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 150);
            $table->string('reason', 20);
            $table->foreignId('city_id')->nullable()->constrained('contest_cities')->restrictOnDelete();
            $table->geometry('geometry', subtype: 'multipolygon', srid: 4326);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->spatialIndex('geometry');
        });

        DB::statement("ALTER TABLE contest_excluded_zones ADD CONSTRAINT contest_excluded_zones_reason_check CHECK (reason IN ('airport', 'port', 'military', 'other'))");
        DB::statement('ALTER TABLE contest_excluded_zones ADD CONSTRAINT contest_excluded_zones_geometry_valid_check CHECK (ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry))');
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_excluded_zones');
    }
};
