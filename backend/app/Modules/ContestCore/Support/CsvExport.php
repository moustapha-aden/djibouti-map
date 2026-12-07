<?php

namespace App\Modules\ContestCore\Support;

use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * CSV exports of the contest, streamed row by row (no dependency, no file on disk).
 * Semicolon separator and UTF-8 BOM, so that spreadsheet software in French opens it directly.
 */
final class CsvExport
{
    /**
     * @param  list<string>  $header
     * @param  iterable<array<int, mixed>>  $rows
     */
    public static function stream(string $filename, array $header, iterable $rows): StreamedResponse
    {
        return new StreamedResponse(function () use ($header, $rows): void {
            $out = fopen('php://output', 'wb');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $header, ';', '"', '');
            foreach ($rows as $row) {
                fputcsv($out, array_map(fn (mixed $value): string => self::cell($value), $row), ';', '"', '');
            }
            fclose($out);
        }, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            'Cache-Control' => 'no-store',
        ]);
    }

    /** Neutralises spreadsheet formulas (CSV injection) and formats decimals with a comma. */
    private static function cell(mixed $value): string
    {
        if (is_float($value)) {
            return str_replace('.', ',', (string) $value);
        }
        $text = (string) $value;

        return $text !== '' && in_array($text[0], ['=', '+', '-', '@', "\t", "\r"], true) ? "'".$text : $text;
    }
}
