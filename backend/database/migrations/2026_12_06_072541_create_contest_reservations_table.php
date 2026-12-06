<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Sector reserved by a group: a team or a participant alone (exactly one of the two).
 * A group takes one place of the sector (question Q1) and holds one reservation at most.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_reservations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('sector_id')->constrained('contest_sectors')->restrictOnDelete();
            $table->foreignId('team_id')->nullable()->unique()->constrained('contest_teams')->cascadeOnDelete();
            $table->foreignId('participant_id')->nullable()->unique()->constrained('contest_participants')->cascadeOnDelete();
            $table->unsignedSmallInteger('places')->default(1);
            $table->foreignId('reserved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index('sector_id');
        });

        DB::statement('ALTER TABLE contest_reservations ADD CONSTRAINT contest_reservations_group_check CHECK ((team_id IS NULL) <> (participant_id IS NULL))');
        DB::statement('ALTER TABLE contest_reservations ADD CONSTRAINT contest_reservations_places_check CHECK (places >= 1)');
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_reservations');
    }
};
