<?php

namespace App\Support;

use RuntimeException;

/**
 * Guards the real database against destructive operations (tests, migrate:fresh, db:wipe…).
 * Only databases named *_test or *_e2e are considered disposable.
 */
final class DatabaseSafety
{
    public static function currentDatabase(): string
    {
        $connection = (string) config('database.default');

        return (string) config("database.connections.{$connection}.database");
    }

    public static function isDisposable(string $database): bool
    {
        return (bool) preg_match('/_(test|e2e)$/', $database);
    }

    /**
     * Whether migrate:fresh / refresh / reset / rollback and db:wipe must be refused.
     * Can be lifted deliberately with DB_ALLOW_DESTRUCTIVE_COMMANDS=true.
     */
    public static function shouldProhibitDestructiveCommands(string $database, bool $explicitlyAllowed): bool
    {
        return ! $explicitlyAllowed && ! self::isDisposable($database);
    }

    /**
     * Stops the test suite when it is not connected to a *_test database
     * (e.g. cached configuration ignoring phpunit.xml).
     *
     * @throws RuntimeException
     */
    public static function assertTestingDatabase(): void
    {
        $database = self::currentDatabase();

        if (! str_ends_with($database, '_test')) {
            throw new RuntimeException(
                "Tests refusés : la base courante est « {$database} » et non une base *_test. "
                .'Lancez « php artisan config:clear » puis vérifiez DB_DATABASE dans phpunit.xml.'
            );
        }
    }
}
