<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The hand-drawn sectors are replaced by the communes already on the map (table districts):
 * a contest commune only adds the contest's own settings (places, opening) to a district of a
 * contest city; its outline stays the district's own geometry, never copied. The participant
 * also names the neighbourhood of each photo (from the neighbourhoods of the map).
 *
 * Reservations and submissions referencing sectors must be empty (they were when this was
 * written): the migration stops otherwise instead of losing anything.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['contest_reservations', 'contest_submissions'] as $table) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException("La table {$table} n'est pas vide : migration des secteurs vers les communes impossible sans reprise des données.");
            }
        }

        Schema::create('contest_communes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('city_id')->constrained('contest_cities')->restrictOnDelete();
            $table->foreignId('district_id')->unique()->constrained('districts')->restrictOnDelete();
            /** Groups (a team or a participant alone) that can reserve the commune. */
            $table->unsignedInteger('capacity');
            $table->boolean('is_open')->default(false);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['city_id', 'is_open']);
        });
        DB::statement('ALTER TABLE contest_communes ADD CONSTRAINT contest_communes_capacity_check CHECK (capacity >= 1)');

        // One commune per district of each contest city. Places and opening come from the
        // published sectors being replaced (a sector without commune counts in the district that
        // contains it); a commune without boundaries on the map stays closed.
        DB::statement(
            "INSERT INTO contest_communes (city_id, district_id, capacity, is_open, created_at, updated_at)
             SELECT c.id, d.id,
                    COALESCE(NULLIF(SUM(s.capacity) FILTER (WHERE s.status = 'published'), 0), 10),
                    d.geometry IS NOT NULL AND COALESCE(bool_or(s.status = 'published'), false),
                    now(), now()
             FROM contest_cities c
             JOIN districts d ON d.region_id = c.region_id
             LEFT JOIN contest_sectors s ON s.city_id = c.id AND (
                 s.district_id = d.id
                 OR (s.district_id IS NULL AND d.geometry IS NOT NULL AND ST_Contains(d.geometry, ST_PointOnSurface(s.geometry)))
             )
             GROUP BY c.id, d.id"
        );

        Schema::table('contest_reservations', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('sector_id');
            $table->foreignId('commune_id')->after('id')->constrained('contest_communes')->restrictOnDelete();
            $table->index('commune_id');
        });

        Schema::table('contest_submission_revisions', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('sector_version_id');
            $table->renameColumn('distance_to_sector_m', 'distance_to_commune_m');
        });

        Schema::table('contest_submissions', function (Blueprint $table): void {
            $table->dropIndex(['sector_id', 'status']);
            $table->dropConstrainedForeignId('sector_id');
            $table->foreignId('commune_id')->nullable()->after('team_id')->constrained('contest_communes')->restrictOnDelete();
            /** Neighbourhood named by the participant (a name of the map, not checked by GPS). */
            $table->foreignId('neighborhood_id')->nullable()->after('commune_id')->constrained('neighborhoods')->restrictOnDelete();
            $table->index(['commune_id', 'status']);
        });

        Schema::dropIfExists('contest_sector_versions');
        Schema::dropIfExists('contest_sectors');
    }

    /** Structure only: the sectors themselves are not recreated. */
    public function down(): void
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
        Schema::create('contest_sector_versions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('sector_id')->constrained('contest_sectors')->cascadeOnDelete();
            $table->unsignedInteger('version');
            $table->geometry('geometry', subtype: 'polygon', srid: 4326);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
            $table->unique(['sector_id', 'version']);
        });

        Schema::table('contest_submissions', function (Blueprint $table): void {
            $table->dropIndex(['commune_id', 'status']);
            $table->dropConstrainedForeignId('neighborhood_id');
            $table->dropConstrainedForeignId('commune_id');
            $table->foreignId('sector_id')->nullable()->constrained('contest_sectors')->restrictOnDelete();
            $table->index(['sector_id', 'status']);
        });
        Schema::table('contest_submission_revisions', function (Blueprint $table): void {
            $table->renameColumn('distance_to_commune_m', 'distance_to_sector_m');
            $table->foreignId('sector_version_id')->nullable()->constrained('contest_sector_versions')->restrictOnDelete();
        });
        Schema::table('contest_reservations', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('commune_id');
            $table->foreignId('sector_id')->constrained('contest_sectors')->restrictOnDelete();
            $table->index('sector_id');
        });

        Schema::dropIfExists('contest_communes');
    }
};
