<?php

namespace Tests\Unit\Contest;

use App\Modules\ContestCore\Services\Sms\DisabledSmsSender;
use App\Modules\ContestCore\Services\Sms\LogSmsSender;
use App\Modules\ContestCore\Services\Sms\SimulatedSmsSender;
use App\Modules\ContestCore\Services\Sms\SmsDriver;
use App\Modules\ContestCore\Services\Sms\SmsUnavailableException;
use PHPUnit\Framework\TestCase;
use RuntimeException;

class SmsDriverTest extends TestCase
{
    public function test_fake_drivers_are_refused_in_production(): void
    {
        foreach (['simulated', 'log'] as $driver) {
            try {
                SmsDriver::fromConfig($driver, 'production');
                $this->fail("Le pilote {$driver} aurait dû être refusé en production.");
            } catch (RuntimeException $exception) {
                $this->assertStringContainsString('interdit en production', $exception->getMessage());
            }
        }
    }

    public function test_the_disabled_driver_is_allowed_in_production(): void
    {
        $this->assertSame(SmsDriver::Disabled, SmsDriver::fromConfig('disabled', 'production'));
    }

    public function test_fake_drivers_are_allowed_outside_production(): void
    {
        $this->assertSame(SmsDriver::Simulated, SmsDriver::fromConfig('simulated', 'local'));
        $this->assertSame(SmsDriver::Log, SmsDriver::fromConfig('log', 'testing'));
    }

    public function test_an_unknown_driver_is_refused(): void
    {
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('Pilote SMS inconnu');

        SmsDriver::fromConfig('twilio-typo', 'local');
    }

    public function test_each_driver_builds_its_sender_and_only_the_simulation_exposes_codes(): void
    {
        $this->assertInstanceOf(SimulatedSmsSender::class, SmsDriver::Simulated->makeSender());
        $this->assertTrue(SmsDriver::Simulated->makeSender()->isSimulated());
        $this->assertInstanceOf(LogSmsSender::class, SmsDriver::Log->makeSender());
        $this->assertFalse(SmsDriver::Log->makeSender()->isSimulated());
        $this->assertInstanceOf(DisabledSmsSender::class, SmsDriver::Disabled->makeSender());
        $this->assertFalse(SmsDriver::Disabled->makeSender()->isSimulated());
    }

    public function test_the_disabled_sender_refuses_to_send(): void
    {
        $this->expectException(SmsUnavailableException::class);

        (new DisabledSmsSender)->send('+25377123456', 'Code : 123456');
    }
}
