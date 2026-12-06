<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Contest jury: one score sheet per juror and photo, three whole marks from 0 to 10
 * (question Q11) and their total out of 30, computed by PostgreSQL.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_scores', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->constrained('contest_submissions')->cascadeOnDelete();
            $table->foreignId('juror_id')->constrained('users')->restrictOnDelete();
            $table->unsignedSmallInteger('photo_quality');
            $table->unsignedSmallInteger('heritage_interest');
            $table->unsignedSmallInteger('story_quality');
            $table->timestamps();

            $table->unique(['submission_id', 'juror_id']);
            $table->index('juror_id');
        });

        DB::statement('ALTER TABLE contest_scores ADD COLUMN total smallint GENERATED ALWAYS AS (photo_quality + heritage_interest + story_quality) STORED');
        DB::statement('ALTER TABLE contest_scores ADD CONSTRAINT contest_scores_marks_check CHECK (photo_quality BETWEEN 0 AND 10 AND heritage_interest BETWEEN 0 AND 10 AND story_quality BETWEEN 0 AND 10)');
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_scores');
    }
};
