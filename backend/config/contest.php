<?php

/*
|--------------------------------------------------------------------------
| Contest « Ma ville, mon patrimoine »
|--------------------------------------------------------------------------
|
| SMS driver used for the participants' login codes:
| - simulated: no SMS is sent; the code is returned by the API and shown at the top of
|   the screen (development and demonstrations only);
| - log: no SMS is sent; the message is written to the application log;
| - disabled: sending is refused (the SMS login is unavailable).
| "simulated" and "log" are refused in production: anybody could log in with any number.
| The real provider will be added as another driver.
|
*/

return [
    'sms' => [
        'driver' => env('CONTEST_SMS_DRIVER', env('APP_ENV') === 'production' ? 'disabled' : 'simulated'),
    ],
];
