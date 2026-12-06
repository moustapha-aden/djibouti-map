<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Registration of a participant (one per participant account) and school of a referent.
 * The pseudonym is the only identity shown to moderators.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_participants', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->restrictOnDelete();
            $table->string('first_name', 100);
            $table->string('last_name', 100);
            $table->date('birth_date');
            $table->foreignId('city_id')->constrained('contest_cities')->restrictOnDelete();
            $table->foreignId('school_id')->nullable()->constrained('contest_schools')->nullOnDelete();
            $table->string('pseudonym', 12)->unique();
            $table->string('rules_version', 50);
            $table->timestamp('rules_accepted_at');
            $table->string('guardian_phone', 20)->nullable();
            $table->string('guardian_consent_status', 20);
            $table->string('guardian_consent_method', 20)->nullable();
            $table->foreignId('guardian_consent_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('guardian_consent_at')->nullable();
            $table->timestamps();

            $table->index('guardian_consent_status');
        });

        DB::statement("ALTER TABLE contest_participants ADD CONSTRAINT contest_participants_consent_status_check CHECK (guardian_consent_status IN ('not_required', 'pending', 'approved'))");
        DB::statement("ALTER TABLE contest_participants ADD CONSTRAINT contest_participants_consent_method_check CHECK (guardian_consent_method IS NULL OR guardian_consent_method IN ('sms', 'referent', 'admin'))");
        // A minor always has a parent's number.
        DB::statement("ALTER TABLE contest_participants ADD CONSTRAINT contest_participants_guardian_check CHECK (guardian_consent_status = 'not_required' OR guardian_phone IS NOT NULL)");
        DB::statement("ALTER TABLE contest_participants ADD CONSTRAINT contest_participants_guardian_phone_format_check CHECK (guardian_phone IS NULL OR guardian_phone ~ '^\\+[0-9]{8,15}$')");

        Schema::table('users', function (Blueprint $table): void {
            /** School of a referent (contest). */
            $table->foreignId('school_id')->nullable()->after('phone')->constrained('contest_schools')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('school_id');
        });
        Schema::dropIfExists('contest_participants');
    }
};
