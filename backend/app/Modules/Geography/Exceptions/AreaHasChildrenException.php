<?php

namespace App\Modules\Geography\Exceptions;

use App\Modules\Geography\Models\AdministrativeArea;
use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * Raised when deleting an area would orphan its children (e.g. a region with districts).
 */
class AreaHasChildrenException extends RuntimeException
{
    public function __construct(public readonly AdministrativeArea $area, public readonly int $childrenCount)
    {
        $level = $area::level();

        parent::__construct(sprintf(
            'Impossible de supprimer « %s » : %d %s(s) y sont rattaché(e)s. Supprimez-les ou rattachez-les ailleurs au préalable.',
            $area->name,
            $childrenCount,
            $level->child()?->label() ?? 'élément',
        ));
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'message' => $this->getMessage(),
            'children_count' => $this->childrenCount,
        ], 409);
    }
}
