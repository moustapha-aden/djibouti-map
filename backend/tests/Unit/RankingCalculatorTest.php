<?php

namespace Tests\Unit;

use App\Modules\ContestJudging\Support\RankingCalculator;
use PHPUnit\Framework\TestCase;

class RankingCalculatorTest extends TestCase
{
    public function test_a_photo_scores_the_average_of_its_jurors_and_a_group_its_best_photo(): void
    {
        $rows = RankingCalculator::rank([
            ['group' => 'team:1', 'photo' => 1, 'totals' => [20, 25]],
            ['group' => 'team:1', 'photo' => 2, 'totals' => [28]],
            ['group' => 'solo:9', 'photo' => 3, 'totals' => [27, 26, 25]],
        ]);

        $this->assertSame(['team:1', 'solo:9'], array_column($rows, 'group'));
        $this->assertSame([28.0, 22.5], [$rows[0]['best'], $rows[0]['second']]);
        $this->assertSame(2, $rows[0]['best_photo']);
        $this->assertSame([1, 2], array_column($rows, 'rank'));
    }

    public function test_the_second_best_photo_breaks_a_tie(): void
    {
        $rows = RankingCalculator::rank([
            ['group' => 'a', 'photo' => 1, 'totals' => [24]],
            ['group' => 'b', 'photo' => 2, 'totals' => [24]],
            ['group' => 'b', 'photo' => 3, 'totals' => [10]],
            ['group' => 'c', 'photo' => 4, 'totals' => [24]],
            ['group' => 'c', 'photo' => 5, 'totals' => [12]],
        ]);

        $this->assertSame(['c', 'b', 'a'], array_column($rows, 'group'));
        $this->assertSame([1, 2, 3], array_column($rows, 'rank'));
    }

    public function test_a_perfect_tie_shares_the_rank_and_skips_the_next(): void
    {
        $rows = RankingCalculator::rank([
            ['group' => 'a', 'photo' => 1, 'totals' => [20, 21]],
            ['group' => 'b', 'photo' => 2, 'totals' => [21, 20]],
            ['group' => 'c', 'photo' => 3, 'totals' => [15]],
        ]);

        $this->assertSame([1, 1, 3], array_column($rows, 'rank'));
        $this->assertSame(20.5, $rows[0]['best']);
    }

    public function test_averages_equal_after_rounding_are_a_tie(): void
    {
        $rows = RankingCalculator::rank([
            ['group' => 'a', 'photo' => 1, 'totals' => [10, 10, 11]],
            ['group' => 'b', 'photo' => 2, 'totals' => [11, 10, 10]],
        ]);

        $this->assertSame([1, 1], array_column($rows, 'rank'));
    }

    public function test_groups_without_any_score_come_last_without_a_rank(): void
    {
        $rows = RankingCalculator::rank([
            ['group' => 'empty', 'photo' => 1, 'totals' => []],
            ['group' => 'scored', 'photo' => 2, 'totals' => [5]],
        ]);

        $this->assertSame(['scored', 'empty'], array_column($rows, 'group'));
        $this->assertSame([1, null], array_column($rows, 'rank'));
        $this->assertSame([1, 0], array_column($rows, 'scored_photos'));
        $this->assertSame([], RankingCalculator::rank([]));
    }
}
