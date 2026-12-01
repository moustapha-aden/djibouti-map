<?php

namespace App\Modules\Geography\Support;

/**
 * Builds (I)LIKE patterns from user input: %, _ and \ are matched literally.
 */
final class LikePattern
{
    public static function escape(string $term): string
    {
        return addcslashes($term, '%_\\');
    }

    public static function contains(string $term): string
    {
        return '%'.self::escape($term).'%';
    }

    public static function startsWith(string $term): string
    {
        return self::escape($term).'%';
    }
}
