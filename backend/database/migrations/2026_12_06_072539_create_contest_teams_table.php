<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Teams of participants (same city), joined with an invitation code. A participant is in
 * one team at most. A team without members is dissolved, never deleted (photos refer to it).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_teams', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 80);
            $table->string('invite_code', 8)->unique();
            $table->foreignId('city_id')->constrained('contest_cities')->restrictOnDelete();
            $table->foreignId('school_id')->nullable()->constrained('contest_schools')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('dissolved_at')->nullable();
            $table->timestamps();
        });

        Schema::create('contest_team_members', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('team_id')->constrained('contest_teams')->cascadeOnDelete();
            $table->foreignId('participant_id')->unique()->constrained('contest_participants')->cascadeOnDelete();
            $table->timestamp('joined_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_team_members');
        Schema::dropIfExists('contest_teams');
    }
};
