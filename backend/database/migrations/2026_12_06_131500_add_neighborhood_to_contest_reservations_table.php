<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Neighbourhood chosen by the group after its commune (optional, one of the commune's
 * neighbourhoods on the map). Each photo starts from it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contest_reservations', function (Blueprint $table): void {
            $table->foreignId('neighborhood_id')->nullable()->after('commune_id')->constrained('neighborhoods')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('contest_reservations', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('neighborhood_id');
        });
    }
};
