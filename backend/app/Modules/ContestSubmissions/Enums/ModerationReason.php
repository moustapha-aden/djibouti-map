<?php

namespace App\Modules\ContestSubmissions\Enums;

/**
 * Reasons of the moderation (plan, section 4.5): a correction or a rejection always has one.
 * A correction reason about the image asks for a new shot; the others only for the text (Q6).
 */
enum ModerationReason: string
{
    // Correction requested
    case StoryInsufficient = 'story_insufficient';
    case TitleUnclear = 'title_unclear';
    case WrongCategory = 'wrong_category';
    case LocalNameToCheck = 'local_name_to_check';
    case PhotoBlurry = 'photo_blurry';
    case SubjectNotVisible = 'subject_not_visible';
    case PeopleWithoutConsent = 'people_without_consent';

    // Rejected
    case NotHeritage = 'not_heritage';
    case Inappropriate = 'inappropriate';
    case NotOriginal = 'not_original';
    case Duplicate = 'duplicate';
    case PrivacyBreach = 'privacy_breach';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::StoryInsufficient => 'Récit à compléter : raconte l\'histoire du lieu',
            self::TitleUnclear => 'Titre à préciser',
            self::WrongCategory => 'Catégorie à revoir',
            self::LocalNameToCheck => 'Nom local ou langue à vérifier',
            self::PhotoBlurry => 'Photo floue, sombre ou de travers',
            self::SubjectNotVisible => 'Le sujet n\'est pas visible sur la photo',
            self::PeopleWithoutConsent => 'Personne reconnaissable sans accord déclaré',
            self::NotHeritage => 'Hors sujet : ce n\'est pas un élément du patrimoine',
            self::Inappropriate => 'Contenu inapproprié',
            self::NotOriginal => 'Photo non originale (écran, affiche, photo déjà publiée)',
            self::Duplicate => 'Doublon d\'une autre photo',
            self::PrivacyBreach => 'Atteinte à la vie privée',
            self::Other => 'Autre motif (voir le message)',
        };
    }

    /** Decision this reason belongs to. */
    public function decision(): ModerationDecision
    {
        return match ($this) {
            self::StoryInsufficient, self::TitleUnclear, self::WrongCategory, self::LocalNameToCheck,
            self::PhotoBlurry, self::SubjectNotVisible, self::PeopleWithoutConsent => ModerationDecision::CorrectionRequested,
            default => ModerationDecision::Rejected,
        };
    }

    /** The participant must take the photo again (question Q6). */
    public function needsNewPhoto(): bool
    {
        return in_array($this, [self::PhotoBlurry, self::SubjectNotVisible, self::PeopleWithoutConsent], true);
    }

    /** A message explaining the reason is mandatory. */
    public function needsMessage(): bool
    {
        return $this === self::Other;
    }

    /**
     * @return list<self>
     */
    public static function forDecision(ModerationDecision $decision): array
    {
        return array_values(array_filter(self::cases(), fn (self $reason): bool => $reason->decision() === $decision));
    }
}
