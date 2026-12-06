<?php

namespace App\Modules\ContestCore\Support;

/**
 * Djibouti mobile numbers (8 digits starting with 7) in E.164: +253 7X XX XX XX.
 * Accepted input: "77 12 34 56", "77.12.34.56", "+253 77 12 34 56", "00253 77123456", "25377123456".
 */
final class PhoneNumber
{
    public const COUNTRY_CODE = '253';

    /** E.164 number (+25377123456), or null when the input is not a Djibouti mobile number. */
    public static function normalize(?string $input): ?string
    {
        $digits = preg_replace('/[\s.\-()\/]/', '', (string) $input) ?? '';

        if (str_starts_with($digits, '+')) {
            $digits = substr($digits, 1);
        } elseif (str_starts_with($digits, '00')) {
            $digits = substr($digits, 2);
        }

        if (strlen($digits) === 11 && str_starts_with($digits, self::COUNTRY_CODE)) {
            $digits = substr($digits, 3);
        }

        return preg_match('/^7\d{7}$/', $digits) === 1 ? '+'.self::COUNTRY_CODE.$digits : null;
    }

    /** "+253 77 •• •• 56": shows enough to recognise one's number, not enough to read it. */
    public static function mask(string $phone): string
    {
        $local = str_starts_with($phone, '+'.self::COUNTRY_CODE) ? substr($phone, 4) : ltrim($phone, '+');

        if (strlen($local) !== 8) {
            return '••••'.substr($local, -2);
        }

        return '+'.self::COUNTRY_CODE.' '.substr($local, 0, 2).' •• •• '.substr($local, 6, 2);
    }
}
