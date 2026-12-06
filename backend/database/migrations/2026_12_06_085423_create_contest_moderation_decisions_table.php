<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Contest moderation: one final decision per sending (submission + revision). The unique key
 * makes a second, concurrent decision on the same sending fail (409 in the API).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_moderation_decisions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->constrained('contest_submissions')->cascadeOnDelete();
            $table->unsignedInteger('revision');
            $table->foreignId('moderator_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('decision', 30);
            $table->string('reason_code', 40)->nullable();
            $table->string('message', 1000)->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['submission_id', 'revision']);
        });

        DB::statement("ALTER TABLE contest_moderation_decisions ADD CONSTRAINT contest_moderation_decisions_decision_check CHECK (decision IN ('validated', 'correction_requested', 'rejected'))");
        // Correction and rejection always carry a reason; a validation never does.
        DB::statement("ALTER TABLE contest_moderation_decisions ADD CONSTRAINT contest_moderation_decisions_reason_check CHECK ((decision = 'validated') = (reason_code IS NULL))");
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_moderation_decisions');
    }
};
