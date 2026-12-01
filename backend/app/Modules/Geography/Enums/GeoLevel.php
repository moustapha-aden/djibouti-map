<?php

namespace App\Modules\Geography\Enums;

use App\Modules\Districts\Models\District;
use App\Modules\Geography\Models\AdministrativeArea;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Regions\Models\Region;

/**
 * Administrative hierarchy of Djibouti: region → district → neighborhood.
 */
enum GeoLevel: string
{
    case Region = 'region';
    case District = 'district';
    case Neighborhood = 'neighborhood';

    /**
     * @return class-string<AdministrativeArea>
     */
    public function modelClass(): string
    {
        return match ($this) {
            self::Region => Region::class,
            self::District => District::class,
            self::Neighborhood => Neighborhood::class,
        };
    }

    public function table(): string
    {
        return match ($this) {
            self::Region => 'regions',
            self::District => 'districts',
            self::Neighborhood => 'neighborhoods',
        };
    }

    public function label(): string
    {
        return match ($this) {
            self::Region => 'région',
            self::District => 'district',
            self::Neighborhood => 'quartier',
        };
    }

    public function parent(): ?self
    {
        return match ($this) {
            self::Region => null,
            self::District => self::Region,
            self::Neighborhood => self::District,
        };
    }

    public function child(): ?self
    {
        return match ($this) {
            self::Region => self::District,
            self::District => self::Neighborhood,
            self::Neighborhood => null,
        };
    }

    /** Foreign key referencing the parent level, e.g. "region_id". */
    public function parentKey(): ?string
    {
        $parent = $this->parent();

        return $parent ? $parent->value.'_id' : null;
    }

    /** Eloquent relation name towards the parent, e.g. "region". */
    public function parentRelation(): ?string
    {
        return $this->parent()?->value;
    }

    /** Eloquent relation name towards the children, e.g. "districts". */
    public function childRelation(): ?string
    {
        return $this->child()?->table();
    }
}
