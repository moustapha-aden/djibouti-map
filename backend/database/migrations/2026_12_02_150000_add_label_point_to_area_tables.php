<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Known position of an area (where its name is written, e.g. an OpenStreetMap place node),
 * kept apart from its boundary: an area can be located on the map before its limits are drawn.
 * It is never turned into a boundary.
 */
return new class extends Migration
{
    private const TABLES = ['regions', 'districts', 'neighborhoods'];

    public function up(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table): void {
                $table->geometry('label_point', subtype: 'point', srid: 4326)->nullable()->after('geometry');
            });
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table): void {
                $table->dropColumn('label_point');
            });
        }
    }
};
