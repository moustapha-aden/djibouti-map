<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cities of the contest: one per region of the map (the region stays the geographic source of
 * truth), with the contest's own display name and whether registrations are open.
 * The rows are created by ContestCitiesSeeder from the existing regions.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_cities', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('region_id')->unique()->constrained('regions')->restrictOnDelete();
            $table->string('display_name', 100);
            $table->boolean('registration_open')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_cities');
    }
};
