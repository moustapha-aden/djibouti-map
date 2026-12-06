<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Role merge decided on 06/12/2026: duplicate roles are removed and the contest names kept.
 * - "manager" (gestionnaire géographique) → "cartographer": same geographic rights, plus the contest sectors;
 * - "viewer" (lecteur, no permission) → "pilot": read-only, contest dashboard.
 * Accounts keep their id, password and sessions; only the role value changes. The default
 * role of a new row becomes "pilot" (least privilege).
 *
 * Rolling back maps every cartographer back to manager and every pilot back to viewer.
 */
return new class extends Migration
{
    private const PREVIOUS_ROLES = "'admin', 'manager', 'agent', 'viewer', 'participant', 'referent', 'moderator', 'juror', 'cartographer', 'pilot'";

    private const ROLES = "'admin', 'agent', 'participant', 'referent', 'moderator', 'juror', 'cartographer', 'pilot'";

    public function up(): void
    {
        DB::statement('ALTER TABLE users DROP CONSTRAINT users_role_check');
        DB::table('users')->where('role', 'manager')->update(['role' => 'cartographer']);
        DB::table('users')->where('role', 'viewer')->update(['role' => 'pilot']);
        DB::statement("ALTER TABLE users ALTER COLUMN role SET DEFAULT 'pilot'");
        DB::statement('ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('.self::ROLES.'))');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE users DROP CONSTRAINT users_role_check');
        DB::table('users')->where('role', 'cartographer')->update(['role' => 'manager']);
        DB::table('users')->where('role', 'pilot')->update(['role' => 'viewer']);
        DB::statement("ALTER TABLE users ALTER COLUMN role SET DEFAULT 'viewer'");
        DB::statement('ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('.self::PREVIOUS_ROLES.'))');
    }
};
