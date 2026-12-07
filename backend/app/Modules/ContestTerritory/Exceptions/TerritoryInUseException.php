<?php

namespace App\Modules\ContestTerritory\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * Raised when deleting a territory record (a school…) still referenced by
 * reservations, photos or schools: the database refuses it (ON DELETE RESTRICT).
 */
class TerritoryInUseException extends RuntimeException
{
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 409);
    }
}
