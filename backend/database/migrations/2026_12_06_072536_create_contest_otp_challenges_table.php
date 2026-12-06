<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * One-time SMS codes: participant login and parental consent of a minor. Only a hash of the
 * code is stored; a code is valid 5 minutes, for 5 attempts, and used once.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_otp_challenges', function (Blueprint $table): void {
            $table->id();
            $table->string('phone', 20);
            $table->string('purpose', 20);
            /** Participant asking for a parental consent code (null for a login). */
            $table->foreignId('user_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->string('code_hash', 64);
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->timestamp('expires_at');
            $table->timestamp('consumed_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['phone', 'purpose']);
        });

        DB::statement("ALTER TABLE contest_otp_challenges ADD CONSTRAINT contest_otp_challenges_purpose_check CHECK (purpose IN ('login', 'guardian_consent'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_otp_challenges');
    }
};
