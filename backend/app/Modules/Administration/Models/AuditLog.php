<?php

namespace App\Modules\Administration\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use LogicException;

/**
 * One entry of the append-only activity journal (see AuditLogger).
 * The database refuses updates and deletions (trigger audit_logs_append_only).
 *
 * @property int $id
 * @property int|null $user_id
 * @property string|null $actor_label
 * @property string $action
 * @property string|null $subject_type
 * @property int|null $subject_id
 * @property string|null $subject_label
 * @property array<string, mixed>|null $changes
 * @property string|null $ip_address
 * @property string|null $user_agent
 * @property Carbon $created_at
 */
class AuditLog extends Model
{
    public const UPDATED_AT = null;

    protected $guarded = ['id'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'changes' => 'array',
            'created_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Journal entries are never rewritten: fail early instead of hitting the trigger. */
    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Le journal d\'activité est en ajout seul.'));
        static::deleting(fn () => throw new LogicException('Le journal d\'activité est en ajout seul.'));
    }
}
