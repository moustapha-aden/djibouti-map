<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Contest sectors: working zones drawn by the cartographers (NOT administrative boundaries).
 * Lifecycle: draft → pending_commune → published; only published sectors are public and
 * bookable. `geometry` is the current outline; every saved outline is also kept in
 * contest_sector_versions (photos will reference the version in force when they were taken).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_sectors', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 30)->unique();
            $table->string('name', 150);
            $table->foreignId('city_id')->constrained('contest_cities')->restrictOnDelete();
            $table->foreignId('district_id')->nullable()->constrained('districts')->restrictOnDelete();
            $table->unsignedInteger('capacity');
            $table->string('status', 20)->default('draft')->index();
            $table->geometry('geometry', subtype: 'polygon', srid: 4326);
            $table->unsignedInteger('version')->default(1);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->spatialIndex('geometry');
        });

        DB::statement("ALTER TABLE contest_sectors ADD CONSTRAINT contest_sectors_status_check CHECK (status IN ('draft', 'pending_commune', 'published'))");
        DB::statement('ALTER TABLE contest_sectors ADD CONSTRAINT contest_sectors_capacity_check CHECK (capacity >= 1)');
        DB::statement('ALTER TABLE contest_sectors ADD CONSTRAINT contest_sectors_geometry_valid_check CHECK (ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry))');

        Schema::create('contest_sector_versions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('sector_id')->constrained('contest_sectors')->cascadeOnDelete();
            $table->unsignedInteger('version');
            $table->geometry('geometry', subtype: 'polygon', srid: 4326);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['sector_id', 'version']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_sector_versions');
        Schema::dropIfExists('contest_sectors');
    }
};
