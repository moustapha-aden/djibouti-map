<?php

use App\Modules\Addressing\Console\ImportOsmStreetsCommand;
use App\Modules\Geography\Console\ImportGeoJsonCommand;
use App\Modules\Neighborhoods\Console\ImportOsmPlacesCommand;
use App\Modules\UrbanInfrastructure\Console\ImportOsmFacilitiesCommand;
use App\Modules\Users\Console\CreateAdminCommand;
use App\Modules\Users\Console\ResetPasswordCommand;
use App\Modules\Users\Http\Middleware\EnsurePasswordChanged;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withCommands([
        ImportGeoJsonCommand::class,
        ImportOsmFacilitiesCommand::class,
        CreateAdminCommand::class,
        ResetPasswordCommand::class,
        ImportOsmStreetsCommand::class,
        ImportOsmPlacesCommand::class,
    ])
    ->withMiddleware(function (Middleware $middleware): void {
        // Rate limiting on every API route (limiters defined in AppServiceProvider).
        $middleware->throttleApi();
        // Sanctum SPA authentication: session cookie + CSRF for requests coming from the
        // frontend (SANCTUM_STATEFUL_DOMAINS); other clients stay stateless.
        $middleware->statefulApi();
        // First login: no change before the account has chosen its own password.
        $middleware->api(append: [EnsurePasswordChanged::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // French messages for the authentication errors shown by the frontend.
        $exceptions->render(function (AuthenticationException $exception, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json(['message' => 'Connectez-vous pour effectuer cette action.'], 401);
            }
        });
        $exceptions->render(function (AccessDeniedHttpException $exception, Request $request) {
            if (($request->is('api/*') || $request->expectsJson()) && $exception->getMessage() === 'This action is unauthorized.') {
                return response()->json(['message' => 'Votre compte ne permet pas cette action.'], 403);
            }
        });
        $exceptions->render(function (HttpException $exception, Request $request) {
            if ($exception->getStatusCode() === 419 && ($request->is('api/*') || $request->expectsJson())) {
                return response()->json(['message' => 'Votre session a expiré : rechargez la page puis réessayez.'], 419);
            }
        });
    })->create();
