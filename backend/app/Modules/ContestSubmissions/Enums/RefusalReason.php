<?php

namespace App\Modules\ContestSubmissions\Enums;

/** Why the server refused a photo at reception. */
enum RefusalReason: string
{
    case OutsideSector = 'outside_sector';
    case ExcludedZone = 'excluded_zone';
    case CapReached = 'cap_reached';
    case NoReservation = 'no_reservation';

    public function label(): string
    {
        return match ($this) {
            self::OutsideSector => 'Photo prise en dehors de votre secteur.',
            self::ExcludedZone => 'Photo prise dans une zone interdite (aéroport, port, zone militaire…).',
            self::CapReached => 'Vous avez atteint le nombre maximal de photos.',
            self::NoReservation => 'Aucun secteur n\'était réservé au moment de l\'envoi.',
        };
    }
}
