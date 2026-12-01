<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('regions', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 150);
            $table->string('code', 50)->unique();
            $table->text('description')->nullable();
            // Nullable: an area may be registered before verified boundaries are available.
            $table->geometry('geometry', subtype: 'multipolygon', srid: 4326)->nullable();
            $table->string('data_status', 20)->default('pending')->index();
            $table->string('source')->nullable();
            $table->timestamps();

            $table->spatialIndex('geometry');
            $table->index('name');
        });

        DB::statement("ALTER TABLE regions ADD CONSTRAINT regions_data_status_check CHECK (data_status IN ('official', 'imported', 'pending'))");
        DB::statement('ALTER TABLE regions ADD CONSTRAINT regions_geometry_valid_check CHECK (geometry IS NULL OR ST_IsValid(geometry))');
    }

    public function down(): void
    {
        Schema::dropIfExists('regions');
    }
};
