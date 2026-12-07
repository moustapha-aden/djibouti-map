"use client";

import { CONTEST_CATEGORIES } from "@/config/contest";
import { cn } from "@/lib/cn";
import type { LocalLanguage, PeopleDeclaration, SubmissionCategory, SubmissionFields } from "@/types/contest";

export const STORY_MIN = 30;

const LANGUAGES: { id: LocalLanguage; label: string }[] = [
  { id: "so", label: "Somali" },
  { id: "aa", label: "Afar" },
  { id: "ar", label: "Arabe" },
  { id: "fr", label: "Français" },
];

/** Wording of question Q8 (same labels as the server). */
const PEOPLE: { id: PeopleDeclaration; label: string }[] = [
  { id: "none", label: "Aucune personne reconnaissable" },
  { id: "consent", label: "Les personnes reconnaissables ont donné leur accord" },
];

const INPUT = "w-full rounded-md border border-heritage-sand bg-white px-3 py-2 text-sm focus:border-heritage-sky-deep focus:outline-none focus:ring-2 focus:ring-heritage-sky-deep/30";
const LABEL = "mb-1 block text-sm font-semibold";

export const EMPTY_FIELDS: SubmissionFields = { neighborhood_id: null, category: "monuments", title: "", local_name: null, local_language: null, story: "", people_declaration: "none" };

export interface NeighborhoodChoice {
  id: number;
  name: string;
}

/**
 * The record is complete enough to be sent (the server validates again). The neighbourhood is
 * required when the commune has some on the map.
 */
export function fieldsReady(fields: SubmissionFields, neighborhoods: NeighborhoodChoice[] = []): boolean {
  const neighborhoodOk = neighborhoods.length === 0 || neighborhoods.some((neighborhood) => neighborhood.id === fields.neighborhood_id);
  return neighborhoodOk && fields.title.trim().length >= 3 && fields.story.trim().length >= STORY_MIN;
}

/** Fields as sent: trimmed, language only with a local name. */
export function cleanFields(fields: SubmissionFields): SubmissionFields {
  const localName = fields.local_name?.trim() || null;
  return { ...fields, title: fields.title.trim(), story: fields.story.trim(), local_name: localName, local_language: localName ? (fields.local_language ?? "so") : null };
}

interface SubmissionFieldsFormProps {
  value: SubmissionFields;
  onChange: (value: SubmissionFields) => void;
  /** Neighbourhoods of the reserved commune (names of the map); empty: no choice asked. */
  neighborhoods?: NeighborhoodChoice[];
  /** Prefix of the field ids, when two forms could be on screen. */
  idPrefix?: string;
}

/** Neighbourhood, category, title, local name and its language, story and the declaration about people. */
export function SubmissionFieldsForm({ value, onChange, neighborhoods = [], idPrefix = "photo" }: SubmissionFieldsFormProps) {
  const set = <K extends keyof SubmissionFields>(key: K, field: SubmissionFields[K]) => onChange({ ...value, [key]: field });
  const id = (name: string) => `${idPrefix}-${name}`;
  const storyLength = value.story.trim().length;

  return (
    <div className="space-y-4">
      {neighborhoods.length > 0 && (
        <div>
          <label htmlFor={id("neighborhood")} className={LABEL}>
            Quartier
          </label>
          <select
            id={id("neighborhood")}
            required
            value={value.neighborhood_id ?? ""}
            onChange={(event) => set("neighborhood_id", event.target.value ? Number(event.target.value) : null)}
            className={INPUT}
          >
            <option value="">Choisis le quartier où tu as pris la photo…</option>
            {neighborhoods.map((neighborhood) => (
              <option key={neighborhood.id} value={neighborhood.id}>
                {neighborhood.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor={id("category")} className={LABEL}>
          Catégorie
        </label>
        <select id={id("category")} value={value.category} onChange={(event) => set("category", event.target.value as SubmissionCategory)} className={INPUT}>
          {CONTEST_CATEGORIES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={id("title")} className={LABEL}>
          Titre
        </label>
        <input id={id("title")} required minLength={3} maxLength={120} value={value.title} onChange={(event) => set("title", event.target.value)} className={INPUT} />
      </div>
      <div className="grid grid-cols-[1fr_9rem] gap-2">
        <div>
          <label htmlFor={id("local-name")} className={LABEL}>
            Nom local du lieu <span className="font-normal text-heritage-ink/60">(facultatif)</span>
          </label>
          <input id={id("local-name")} maxLength={150} value={value.local_name ?? ""} onChange={(event) => set("local_name", event.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor={id("local-language")} className={LABEL}>
            Langue
          </label>
          <select
            id={id("local-language")}
            value={value.local_language ?? "so"}
            onChange={(event) => set("local_language", event.target.value as LocalLanguage)}
            className={INPUT}
            disabled={!value.local_name?.trim()}
          >
            {LANGUAGES.map((language) => (
              <option key={language.id} value={language.id}>
                {language.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor={id("story")} className={LABEL}>
          Raconte l&apos;histoire du lieu
        </label>
        <textarea id={id("story")} required minLength={STORY_MIN} maxLength={3000} rows={6} value={value.story} onChange={(event) => set("story", event.target.value)} className={INPUT} />
        <p className={cn("mt-1 text-xs", storyLength < STORY_MIN ? "text-heritage-ink/60" : "text-heritage-green-deep")}>
          {storyLength} / {STORY_MIN} caractères minimum
        </p>
      </div>
      <fieldset className="space-y-1.5 text-sm">
        <legend className={LABEL}>Personnes sur la photo</legend>
        {PEOPLE.map((option) => (
          <label key={option.id} className="flex items-start gap-2">
            <input type="radio" name={id("people")} checked={value.people_declaration === option.id} onChange={() => set("people_declaration", option.id)} className="mt-1" />
            {option.label}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
