<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seeds only the first administrator. No fictitious data is ever seeded:
     * geographic data comes from verified sources (imports), never from fakes.
     */
    public function run(): void
    {
        $this->call(AdminUserSeeder::class);
    }
}
