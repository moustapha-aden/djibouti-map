<?php

namespace App\Modules\Geography\Support;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;
use JsonException;
use RuntimeException;

/**
 * Read-only access to OpenStreetMap through Overpass (ODbL data), with saved snapshots so
 * that an import writes exactly the data that was reviewed in its dry run.
 */
final class OverpassClient
{
    /** @var list<string> */
    public const DEFAULT_ENDPOINTS = [
        'https://overpass-api.de/api/interpreter',
        'https://overpass.kumi.systems/api/interpreter',
        'https://overpass.private.coffee/api/interpreter',
    ];

    /**
     * Runs the query, trying each endpoint in turn.
     *
     * @param  list<string>  $endpoints
     * @return list<array<string, mixed>>
     *
     * @throws RuntimeException when every endpoint fails.
     */
    public function fetch(string $query, array $endpoints = self::DEFAULT_ENDPOINTS): array
    {
        $failures = [];

        foreach ($endpoints as $endpoint) {
            try {
                $elements = Http::timeout(200)
                    ->withUserAgent('DjiboutiMap/0.1 (OSM import)')
                    ->retry(2, 5000, throw: false)
                    ->asForm()
                    ->post($endpoint, ['data' => $query])
                    ->throw()
                    ->json('elements');

                if (is_array($elements)) {
                    return $elements;
                }
                $failures[] = "{$endpoint} : réponse inattendue";
            } catch (ConnectionException|RequestException $exception) {
                $failures[] = "{$endpoint} : ".mb_substr($exception->getMessage(), 0, 120);
            }
        }

        throw new RuntimeException("Aucun serveur Overpass n'a répondu :\n- ".implode("\n- ", $failures));
    }

    /**
     * Reads a snapshot written by {@see save()}.
     *
     * @return array{0: list<array<string, mixed>>, 1: string} Elements and snapshot date.
     *
     * @throws RuntimeException|JsonException
     */
    public function load(string $path): array
    {
        if (! is_file($path)) {
            throw new RuntimeException("Instantané introuvable : {$path}");
        }
        $snapshot = json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);
        if (! is_array($snapshot['elements'] ?? null)) {
            throw new RuntimeException("Instantané invalide (« elements » manquant) : {$path}");
        }

        return [$snapshot['elements'], (string) ($snapshot['fetched_at'] ?? 'inconnu')];
    }

    /**
     * @param  list<array<string, mixed>>  $elements
     *
     * @throws JsonException
     */
    public function save(string $path, array $elements, string $fetchedAt): void
    {
        file_put_contents($path, json_encode(['fetched_at' => $fetchedAt, 'elements' => $elements], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
    }
}
