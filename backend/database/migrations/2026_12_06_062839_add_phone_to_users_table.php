<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Contest participants log in with a phone number and an SMS code: they have neither
 * e-mail address nor password. Staff accounts keep both. Every account has at least an
 * e-mail address or a phone number (CHECK). Existing accounts are not modified.
 *
 * The role constraint is widened to the contest roles (participant, referent, moderator,
 * juror, cartographer, pilot).
 *
 * Rolling back is refused by PostgreSQL while phone-only accounts or contest roles exist.
 */
return new class extends Migration
{
    private const PREVIOUS_ROLES = "'admin', 'manager', 'agent', 'viewer'";

    private const ROLES = "'admin', 'manager', 'agent', 'viewer', 'participant', 'referent', 'moderator', 'juror', 'cartographer', 'pilot'";

    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('phone', 20)->nullable()->unique()->after('email');
            $table->string('email')->nullable()->change();
            $table->string('password')->nullable()->change();
        });

        DB::statement('ALTER TABLE users ADD CONSTRAINT users_email_or_phone_check CHECK (email IS NOT NULL OR phone IS NOT NULL)');
        DB::statement('ALTER TABLE users DROP CONSTRAINT users_role_check');
        DB::statement('ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('.self::ROLES.'))');
        DB::statement("ALTER TABLE users ADD CONSTRAINT users_phone_format_check CHECK (phone IS NULL OR phone ~ '^\\+[0-9]{8,15}$')");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_phone_format_check');
        DB::statement('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_or_phone_check');
        DB::statement('ALTER TABLE users DROP CONSTRAINT users_role_check');
        DB::statement('ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('.self::PREVIOUS_ROLES.'))');

        Schema::table('users', function (Blueprint $table): void {
            $table->string('password')->nullable(false)->change();
            $table->string('email')->nullable(false)->change();
            $table->dropUnique(['phone']);
            $table->dropColumn('phone');
        });
    }
};
