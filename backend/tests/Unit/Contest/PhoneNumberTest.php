<?php

namespace Tests\Unit\Contest;

use App\Modules\ContestCore\Support\PhoneNumber;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class PhoneNumberTest extends TestCase
{
    /**
     * @return array<string, array{0: string, 1: string|null}>
     */
    public static function numbers(): array
    {
        return [
            'local with spaces' => ['77 12 34 56', '+25377123456'],
            'local with dots' => ['77.12.34.56', '+25377123456'],
            'international' => ['+253 77 12 34 56', '+25377123456'],
            'international 00' => ['00253 77123456', '+25377123456'],
            'country code without +' => ['25377123456', '+25377123456'],
            'landline' => ['21 35 00 00', null],
            'too short' => ['77 12 34', null],
            'too long' => ['77 12 34 567', null],
            'other country' => ['+33 6 12 34 56 78', null],
            'letters' => ['77 AB 34 56', null],
            'empty' => ['', null],
        ];
    }

    #[DataProvider('numbers')]
    public function test_it_normalizes_djibouti_mobile_numbers(string $input, ?string $expected): void
    {
        $this->assertSame($expected, PhoneNumber::normalize($input));
    }

    public function test_it_masks_a_number_keeping_the_first_and_last_two_digits(): void
    {
        $this->assertSame('+253 77 •• •• 56', PhoneNumber::mask('+25377123456'));
    }
}
