<?php

namespace Tests;

use App\Support\DatabaseSafety;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Runs right after the application (and its configuration) is booted and
     * BEFORE any testing trait: RefreshDatabase would otherwise wipe the database.
     * (beforeRefreshingDatabase() cannot be used: the RefreshDatabase trait redefines it.)
     *
     * @return array<class-string, class-string>
     */
    protected function setUpTraits()
    {
        DatabaseSafety::assertTestingDatabase();

        return parent::setUpTraits();
    }
}
