<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Photos of the contest. A submission (the "record": title, story…) keeps its identity through
 * corrections; each shot is a revision with its photo, position and the checks computed at
 * reception. Photos are on the private disk, named by UUID.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_submissions', function (Blueprint $table): void {
            $table->id();
            $table->uuid('client_uuid')->unique();
            $table->foreignId('participant_id')->constrained('contest_participants')->restrictOnDelete();
            /** Team at the time of sending, frozen (question Q4). */
            $table->foreignId('team_id')->nullable()->constrained('contest_teams')->restrictOnDelete();
            $table->foreignId('sector_id')->nullable()->constrained('contest_sectors')->restrictOnDelete();
            $table->string('category', 30);
            $table->string('title', 120);
            $table->string('local_name', 150)->nullable();
            $table->string('local_language', 2)->nullable();
            $table->text('story');
            $table->string('people_declaration', 20);
            $table->string('status', 30);
            /** Why the server refused it at reception (status "refused"). */
            $table->string('refusal_reason', 30)->nullable();
            $table->unsignedSmallInteger('current_revision')->default(1);
            $table->string('withdrawn_reason', 255)->nullable();
            $table->timestamp('withdrawn_at')->nullable();
            $table->foreignId('withdrawn_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['participant_id', 'status']);
            $table->index(['sector_id', 'status']);
            $table->index('team_id');
        });

        DB::statement("ALTER TABLE contest_submissions ADD CONSTRAINT contest_submissions_status_check CHECK (status IN ('refused', 'submitted', 'validated', 'correction_requested', 'rejected', 'withdrawn'))");
        DB::statement("ALTER TABLE contest_submissions ADD CONSTRAINT contest_submissions_category_check CHECK (category IN ('monuments', 'places', 'crafts', 'festivities', 'oral-memory', 'place-names'))");
        DB::statement("ALTER TABLE contest_submissions ADD CONSTRAINT contest_submissions_language_check CHECK (local_language IS NULL OR local_language IN ('so', 'aa', 'ar', 'fr'))");
        DB::statement("ALTER TABLE contest_submissions ADD CONSTRAINT contest_submissions_people_check CHECK (people_declaration IN ('none', 'consent'))");
        DB::statement('ALTER TABLE contest_submissions ADD CONSTRAINT contest_submissions_story_check CHECK (char_length(story) >= 30)');
        DB::statement("ALTER TABLE contest_submissions ADD CONSTRAINT contest_submissions_refusal_check CHECK ((status = 'refused') = (refusal_reason IS NOT NULL))");

        Schema::create('contest_submission_revisions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->constrained('contest_submissions')->cascadeOnDelete();
            $table->unsignedSmallInteger('revision');
            /** Null when the shot was refused at reception: the photo is not kept. */
            $table->string('photo_path')->nullable();
            $table->string('thumbnail_path')->nullable();
            $table->char('photo_sha256', 64)->nullable();
            $table->geometry('location', subtype: 'point', srid: 4326);
            $table->decimal('accuracy_m', 7, 1)->nullable();
            $table->timestamp('captured_at');
            $table->timestamp('received_at')->useCurrent();
            $table->foreignId('sector_version_id')->nullable()->constrained('contest_sector_versions')->restrictOnDelete();
            $table->decimal('distance_to_sector_m', 9, 1)->nullable();
            $table->boolean('in_excluded_zone')->default(false);

            $table->unique(['submission_id', 'revision']);
            $table->spatialIndex('location');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_submission_revisions');
        Schema::dropIfExists('contest_submissions');
    }
};
