<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Settings of the contest « Ma ville, mon patrimoine » changed by an administrator
 * (GPS tolerance, photo cap, judging open…). Only overrides are stored: the defaults
 * live in App\Modules\ContestCore\Enums\ContestSettingKey. The table starts empty.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contest_settings', function (Blueprint $table): void {
            $table->string('key', 50)->primary();
            $table->jsonb('value')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('updated_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contest_settings');
    }
};
