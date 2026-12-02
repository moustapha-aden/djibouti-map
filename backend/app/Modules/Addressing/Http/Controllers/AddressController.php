<?php

namespace App\Modules\Addressing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Addressing\Enums\AddressStatus;
use App\Modules\Addressing\Http\Requests\AddressRequest;
use App\Modules\Addressing\Http\Requests\RejectAddressRequest;
use App\Modules\Addressing\Http\Resources\AddressResource;
use App\Modules\Addressing\Models\Address;
use App\Modules\Addressing\Services\AddressService;
use App\Modules\Addressing\Support\AddressingAccess;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\Administration\Services\RecordJournal;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Addresses: field agents propose, managers validate or reject. Visitors only see validated
 * addresses (without photo nor agent).
 */
class AddressController extends Controller
{
    /** @var list<string> */
    private const JOURNAL_FIELDS = ['street_id', 'number', 'status', 'notes', 'accuracy_m', 'longitude', 'latitude'];

    public function __construct(
        private readonly AddressService $addresses,
        private readonly RecordJournal $journal,
        private readonly AuditLogger $audit,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['sometimes', Rule::enum(AddressStatus::class)],
            'street_id' => ['sometimes', 'integer'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'mine' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:200'],
        ]);

        return AddressResource::collection($this->addresses->paginate(
            $request->user(),
            [...$filters, 'mine' => $request->boolean('mine')],
            (int) ($filters['per_page'] ?? 50),
        ));
    }

    public function show(Request $request, int $address): AddressResource
    {
        return new AddressResource($this->addresses->find($address, $request->user(), checkVisibility: true));
    }

    /** Field survey. 201 when created, 200 when the same survey (client_uuid) was already received. */
    public function store(AddressRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        [$address, $created] = DB::transaction(function () use ($request, $user): array {
            [$address, $created] = $this->addresses->propose($request->safe()->except('photo'), $user, $request->file('photo'));
            if ($created) {
                $this->journal->created('address', $address, self::JOURNAL_FIELDS);
            }

            return [$address, $created];
        });

        return (new AddressResource($address))->response()->setStatusCode($created ? 201 : 200);
    }

    public function update(AddressRequest $request, Address $address): AddressResource
    {
        /** @var User $user */
        $user = $request->user();
        $before = $this->addresses->find($address->id)->getAttributes();
        $validated = $request->validated();

        $updated = DB::transaction(function () use ($address, $validated, $user, $before): Address {
            $updated = $this->addresses->update($address, $validated, $user);
            $this->journal->updated('address', $before, $updated, [...$validated, 'status' => true], self::JOURNAL_FIELDS);

            return $updated;
        });

        return new AddressResource($updated);
    }

    public function validateAddress(Request $request, Address $address): AddressResource
    {
        $this->ensureValidator($request);
        /** @var User $user */
        $user = $request->user();

        $validated = DB::transaction(function () use ($address, $user): Address {
            $before = $address->status->value;
            $validated = $this->addresses->validate($address, $user);
            $this->audit->record('validated', 'address', $validated->id, AddressService::label($validated->number, $validated->street?->name), [
                'status' => ['old' => $before, 'new' => AddressStatus::Validated->value],
            ]);

            return $validated;
        });

        return new AddressResource($validated);
    }

    public function reject(RejectAddressRequest $request, Address $address): AddressResource
    {
        /** @var User $user */
        $user = $request->user();
        $reason = (string) $request->validated('reason');

        $rejected = DB::transaction(function () use ($address, $user, $reason): Address {
            $before = $address->status->value;
            $rejected = $this->addresses->reject($address, $reason, $user);
            $this->audit->record('rejected', 'address', $rejected->id, AddressService::label($rejected->number, $rejected->street?->name), [
                'status' => ['old' => $before, 'new' => AddressStatus::Rejected->value],
                'reason' => $reason,
            ]);

            return $rejected;
        });

        return new AddressResource($rejected);
    }

    public function destroy(Request $request, Address $address): Response
    {
        if ($reason = AddressingAccess::changeDenial($request->user(), $address)) {
            throw new AuthorizationException($reason);
        }

        DB::transaction(function () use ($address): void {
            $this->journal->deleted('address', $this->addresses->find($address->id), self::JOURNAL_FIELDS);
            $this->addresses->delete($address);
        });

        return response()->noContent();
    }

    /** Photo of the door: staff only (managers, or the agent who took it). */
    public function photo(Request $request, Address $address): BinaryFileResponse
    {
        if (! AddressingAccess::canSeePhoto($request->user(), $address)) {
            throw new AuthorizationException('Photo réservée au personnel chargé de l\'adressage.');
        }
        $path = $this->addresses->photoPath($address) ?? throw new NotFoundHttpException('Aucune photo pour cette adresse.');

        return response()->file($path, ['Cache-Control' => 'private, max-age=300', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function geojson(): JsonResponse
    {
        return response()->json($this->addresses->featureCollection(), headers: ['Content-Type' => 'application/geo+json']);
    }

    private function ensureValidator(Request $request): void
    {
        if (! AddressingAccess::canValidate($request->user())) {
            throw new AuthorizationException('Seul un gestionnaire peut valider une adresse.');
        }
    }
}
