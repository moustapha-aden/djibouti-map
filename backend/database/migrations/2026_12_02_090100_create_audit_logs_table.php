<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 6: append-only journal of important actions (data changes, imports,
 * authentication, user management). A trigger refuses any deletion or rewrite;
 * the only allowed update is user_id → NULL when a user row is deleted.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            // Snapshot of who acted ("Nom <email>", or "console" for artisan commands).
            $table->string('actor_label', 255)->nullable();
            $table->string('action', 50);
            $table->string('subject_type', 50)->nullable();
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->string('subject_label', 255)->nullable();
            // Changed fields {field: {old, new}}, import report, etc. Never passwords.
            $table->jsonb('changes')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['subject_type', 'subject_id']);
            $table->index('action');
            $table->index('created_at');
        });

        DB::unprepared(<<<'SQL'
            CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    RAISE EXCEPTION 'audit_logs est un journal en ajout seul : suppression interdite';
                END IF;
                IF NEW.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id
                   OR (NEW.id, NEW.actor_label, NEW.action, NEW.subject_type, NEW.subject_id, NEW.subject_label,
                       NEW.changes, NEW.ip_address, NEW.user_agent, NEW.created_at)
                      IS DISTINCT FROM
                      (OLD.id, OLD.actor_label, OLD.action, OLD.subject_type, OLD.subject_id, OLD.subject_label,
                       OLD.changes, OLD.ip_address, OLD.user_agent, OLD.created_at) THEN
                    RAISE EXCEPTION 'audit_logs est un journal en ajout seul : modification interdite';
                END IF;
                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;

            CREATE TRIGGER audit_logs_append_only
                BEFORE UPDATE OR DELETE ON audit_logs
                FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
            SQL);
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        DB::unprepared('DROP FUNCTION IF EXISTS audit_logs_append_only()');
    }
};
