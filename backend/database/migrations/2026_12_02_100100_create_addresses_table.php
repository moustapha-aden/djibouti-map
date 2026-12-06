<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Addressing: one address = the point of a door, surveyed in the field by an agent
 * ("proposed"), then "validated" or "rejected" by a manager. The administrative areas are
 * NOT stored: they are computed by PostGIS when read (ST_Covers), like facilities.
 * No personal data about the occupants is recorded.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('addresses', function (Blueprint $table): void {
            $table->id();
            // Generated on the phone: makes the offline synchronisation idempotent.
            $table->uuid('client_uuid')->unique();
            $table->foreignId('street_id')->nullable()->constrained('streets')->restrictOnDelete();
            $table->string('number', 20)->nullable();
            $table->geometry('location', subtype: 'point', srid: 4326);
            // GPS accuracy reported by the device, in metres.
            $table->decimal('accuracy_m', 7, 2)->nullable();
            $table->string('status', 20)->default('proposed')->index();
            $table->text('rejection_reason')->nullable();
            $table->text('notes')->nullable();
            // Private storage (storage/app/private/addresses), served to staff only.
            $table->string('photo_path')->nullable();
            $table->timestamp('surveyed_at');
            $table->foreignId('surveyed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('validated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('validated_at')->nullable();
            $table->timestamps();

            $table->spatialIndex('location');
            $table->index(['street_id', 'number']);
        });

        DB::statement("ALTER TABLE addresses ADD CONSTRAINT addresses_status_check CHECK (status IN ('proposed', 'validated', 'rejected'))");
        DB::statement('ALTER TABLE addresses ADD CONSTRAINT addresses_location_valid_check CHECK (ST_IsValid(location) AND NOT ST_IsEmpty(location))');
        // A validated number is unique in its street (case-insensitive: "12 bis" = "12 BIS").
        DB::statement("CREATE UNIQUE INDEX addresses_validated_number_unique ON addresses (street_id, lower(number)) WHERE status = 'validated' AND street_id IS NOT NULL AND number IS NOT NULL");
    }

    public function down(): void
    {
        Schema::dropIfExists('addresses');
    }
};
