<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Addressing: streets. A street name is "proposed" until the commune validates it
 * ("validated", with the reference of the decision in `source`). The line geometry is
 * optional and only comes from a GeoJSON file: no street is drawn by guesswork.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('streets', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 200);
            $table->string('code', 50)->unique();
            $table->text('description')->nullable();
            $table->string('status', 20)->default('proposed')->index();
            $table->string('source')->nullable();
            $table->geometry('geometry', subtype: 'multilinestring', srid: 4326)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->spatialIndex('geometry');
            $table->index('name');
        });

        DB::statement("ALTER TABLE streets ADD CONSTRAINT streets_status_check CHECK (status IN ('proposed', 'validated'))");
        DB::statement('ALTER TABLE streets ADD CONSTRAINT streets_geometry_valid_check CHECK (geometry IS NULL OR (ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry)))');
    }

    public function down(): void
    {
        Schema::dropIfExists('streets');
    }
};
