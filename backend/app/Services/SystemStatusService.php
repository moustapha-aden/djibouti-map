<?php

namespace App\Services;

use Illuminate\Database\ConnectionInterface;
use Illuminate\Database\DatabaseManager;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Reports the technical health of the platform (database and PostGIS availability).
 */
final class SystemStatusService
{
    public function __construct(private readonly DatabaseManager $database) {}

    /**
     * @return array{connected: bool, driver: string, postgis: array{installed: bool, version: string|null}|null}
     */
    public function databaseStatus(): array
    {
        $driver = (string) config('database.default');

        try {
            $connection = $this->database->connection();
            $connection->getPdo();
        } catch (Throwable $exception) {
            Log::warning('Database connection unavailable.', ['exception' => $exception->getMessage()]);

            return ['connected' => false, 'driver' => $driver, 'postgis' => null];
        }

        return [
            'connected' => true,
            'driver' => $connection->getDriverName(),
            'postgis' => $connection->getDriverName() === 'pgsql'
                ? $this->postgisStatus($connection)
                : null,
        ];
    }

    /**
     * @return array{installed: bool, version: string|null}
     */
    private function postgisStatus(ConnectionInterface $connection): array
    {
        $extension = $connection->selectOne(
            "select extversion as version from pg_extension where extname = 'postgis'"
        );

        return [
            'installed' => $extension !== null,
            'version' => $extension?->version,
        ];
    }
}
