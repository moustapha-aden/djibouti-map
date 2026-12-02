<?php

namespace App\Modules\Users\Support;

/**
 * Generated passwords meant to be read in a terminal and typed by hand: no ambiguous
 * characters (0/O, 1/l/I), grouped by 4 for readability. 16 characters from a 54-symbol
 * alphabet, always with letters and digits (password policy).
 */
final class PasswordGenerator
{
    private const LETTERS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';

    private const DIGITS = '23456789';

    public static function generate(): string
    {
        $alphabet = self::LETTERS.self::DIGITS;
        do {
            $characters = '';
            for ($i = 0; $i < 16; $i++) {
                $characters .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
        } while (! preg_match('/[A-Za-z]/', $characters) || ! preg_match('/[0-9]/', $characters));

        return implode('-', str_split($characters, 4));
    }
}
