<?php

namespace App\Modules\ContestSubmissions\Enums;

/** Why the server refused a photo at reception. */
enum RefusalReason: string
{
    case OutsideCommune = 'outside_commune';
    case ExcludedZone = 'excluded_zone';
    case CapReached = 'cap_reached';
    case NoReservation = 'no_reservation';

    public function label(): string
    {
        return match ($this) {
            self::OutsideCommune => 'Photo prise en dehors de votre commune.',
            self::ExcludedZone => 'Photo prise dans une zone interdite (aéroport, port, zone militaire…).',
            self::CapReached => 'Vous avez atteint le nombre maximal de photos.',
            self::NoReservation => 'Aucune commune n\'était réservée au moment de l\'envoi.',
        };
    }
}
