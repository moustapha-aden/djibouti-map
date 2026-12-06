<?php

namespace App\Modules\ContestCore\Services;

use InvalidArgumentException;

/**
 * Reads the list of schools (CSV, UTF-8, separator « ; » or « , »). Header row required, with
 * the columns « nom » and « ville », and optionally « commune » (any order, case and accents
 * ignored; « etablissement » / « name » / « city » are accepted too).
 */
final class SchoolCsvParser
{
    /** @var array<string, list<string>> */
    private const COLUMNS = [
        'name' => ['nom', 'name', 'etablissement', 'nom de l etablissement'],
        'city' => ['ville', 'city', 'region'],
        'commune' => ['commune', 'district'],
    ];

    /**
     * @return array<int, array{name: string, city: string, commune: string}> Line number => row.
     *
     * @throws InvalidArgumentException when the header is missing a required column.
     */
    public function parse(string $content): array
    {
        $content = preg_replace('/^\xEF\xBB\xBF/', '', $content) ?? $content;
        $lines = preg_split('/\r\n|\n|\r/', $content) ?: [];
        $header = array_shift($lines) ?? '';
        $delimiter = substr_count($header, ';') >= substr_count($header, ',') ? ';' : ',';

        $positions = [];
        foreach (str_getcsv($header, $delimiter, '"', '') as $index => $label) {
            $normalized = ContestSchoolService::normalize($label);
            foreach (self::COLUMNS as $column => $aliases) {
                if (in_array($normalized, $aliases, true)) {
                    $positions[$column] ??= $index;
                }
            }
        }
        foreach (['name' => 'nom', 'city' => 'ville'] as $column => $label) {
            if (! isset($positions[$column])) {
                throw new InvalidArgumentException("Colonne « {$label} » absente de la première ligne du fichier (attendu : nom ; ville ; commune).");
            }
        }

        $rows = [];
        foreach ($lines as $offset => $line) {
            if (trim($line) === '') {
                continue;
            }
            $cells = str_getcsv($line, $delimiter, '"', '');
            $cell = fn (string $column): string => isset($positions[$column]) ? trim((string) ($cells[$positions[$column]] ?? '')) : '';
            $rows[$offset + 2] = ['name' => $cell('name'), 'city' => $cell('city'), 'commune' => $cell('commune')];
        }

        return $rows;
    }
}
