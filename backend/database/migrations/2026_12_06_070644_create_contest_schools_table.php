<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Schools of the contest (pupils may join with their school; a referent belongs to one).
 * A school can be linked to the OpenStreetMap education facility it comes from (position
 * taken from it); a school from the MENFOP list may have no position.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_schools', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 200);
            $table->foreignId('city_id')->constrained('contest_cities')->restrictOnDelete();
            $table->foreignId('district_id')->nullable()->constrained('districts')->restrictOnDelete();
            $table->foreignId('facility_id')->nullable()->unique()->constrained('facilities')->nullOnDelete();
            $table->geometry('location', subtype: 'point', srid: 4326)->nullable();
            $table->string('source')->nullable();
            $table->timestamps();

            $table->spatialIndex('location');
        });

        // Same school name only once per city (case-insensitive).
        DB::statement('CREATE UNIQUE INDEX contest_schools_city_name_unique ON contest_schools (city_id, lower(name))');
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_schools');
    }
};
