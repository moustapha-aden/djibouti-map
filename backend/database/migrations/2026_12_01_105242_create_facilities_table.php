<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Public facilities (schools, health, administrations…). The administrative
     * area of a facility is NOT stored: it is computed by PostGIS when read
     * (ST_Covers), so it never gets out of sync with the boundaries.
     */
    public function up(): void
    {
        Schema::create('facilities', function (Blueprint $table): void {
            $table->id();
            // Nullable: many real facilities are unnamed in their source (e.g. OpenStreetMap).
            $table->string('name', 200)->nullable();
            $table->string('category', 30)->index();
            $table->string('subcategory', 50)->nullable();
            $table->text('description')->nullable();
            $table->string('address')->nullable();
            $table->geometry('location', subtype: 'point', srid: 4326);
            $table->string('data_status', 20)->default('pending')->index();
            $table->string('source')->nullable();
            // Identifier in the source dataset (e.g. "osm:node/123"): makes imports idempotent.
            $table->string('external_ref', 100)->nullable()->unique();
            // Extra source information (operator, phone, opening hours…). Not "attributes": reserved by Eloquent.
            $table->jsonb('metadata')->nullable();
            $table->timestamps();

            $table->spatialIndex('location');
            $table->index('name');
        });

        DB::statement("ALTER TABLE facilities ADD CONSTRAINT facilities_category_check CHECK (category IN ('education', 'health', 'administration', 'security', 'worship', 'transport', 'utilities', 'sport_culture'))");
        DB::statement("ALTER TABLE facilities ADD CONSTRAINT facilities_data_status_check CHECK (data_status IN ('official', 'imported', 'pending'))");
        DB::statement('ALTER TABLE facilities ADD CONSTRAINT facilities_location_valid_check CHECK (ST_IsValid(location) AND NOT ST_IsEmpty(location))');
    }

    public function down(): void
    {
        Schema::dropIfExists('facilities');
    }
};
