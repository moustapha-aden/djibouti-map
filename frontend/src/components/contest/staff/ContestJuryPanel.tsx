"use client";

import { ArrowLeft, CheckCircle2, ImageOff, Lock, Save, X } from "lucide-react";
import { useCallback, useState } from "react";

import { ContestCityPicker } from "@/components/contest/staff/ContestCityPicker";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { useJuryMapLayers } from "@/hooks/useJuryMapLayers";
import { usePrivateImage } from "@/hooks/usePrivateImage";
import { cn } from "@/lib/cn";
import { HttpError, toError } from "@/lib/http";
import { listContestCities, listJuryPhotos, scoreJuryPhoto } from "@/services/contestService";
import type { JuryMarks, JuryPhoto } from "@/types/contest";

type JuryFilter = "all" | "to_score" | "scored";

const FILTERS: { value: JuryFilter; label: string }[] = [
  { value: "to_score", label: "À noter" },
  { value: "scored", label: "Notées" },
  { value: "all", label: "Toutes" },
];

const CRITERIA: { key: keyof JuryMarks; label: string; hint: string }[] = [
  { key: "photo_quality", label: "Qualité de la photo", hint: "Cadrage, lumière, netteté" },
  { key: "heritage_interest", label: "Intérêt patrimonial", hint: "Ce que le lieu ou l'objet représente" },
  { key: "story_quality", label: "Qualité du récit", hint: "Le texte qui accompagne la photo" },
];

const SCALE = Array.from({ length: 11 }, (_, index) => index);

type Draft = Record<keyof JuryMarks, number | null>;

function draftOf(photo: JuryPhoto): Draft {
  return {
    photo_quality: photo.my_score?.photo_quality ?? null,
    heritage_interest: photo.my_score?.heritage_interest ?? null,
    story_quality: photo.my_score?.story_quality ?? null,
  };
}

function messageOf(failure: unknown): string {
  if (failure instanceof HttpError) return Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

function Thumb({ url, alt }: { url: string | null; alt: string }) {
  const src = usePrivateImage(url);
  return (
    <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-hover">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <ImageOff className="size-4 text-muted" aria-hidden />
      )}
    </span>
  );
}

/** One photo and the juror's score sheet. */
function JuryDetail({ photo, open, onBack, onSaved }: { photo: JuryPhoto; open: boolean; onBack: () => void; onSaved: (saved: JuryPhoto) => void }) {
  const image = usePrivateImage(photo.photo_url);
  const [enlarged, setEnlarged] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftOf(photo));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const complete = CRITERIA.every((criterion) => draft[criterion.key] !== null);
  const total = CRITERIA.reduce((sum, criterion) => sum + (draft[criterion.key] ?? 0), 0);
  const unchanged = photo.my_score !== null && CRITERIA.every((criterion) => draft[criterion.key] === photo.my_score?.[criterion.key]);

  const save = async () => {
    if (!complete) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await scoreJuryPhoto(photo.id, {
        photo_quality: draft.photo_quality ?? 0,
        heritage_interest: draft.heritage_interest ?? 0,
        story_quality: draft.story_quality ?? 0,
      });
      onSaved(saved);
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 text-xs">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-accent hover:underline">
        <ArrowLeft className="size-3.5" aria-hidden />
        Retour à la liste
      </button>

      <div className="overflow-hidden rounded-lg bg-black">
        {image ? (
          <button type="button" onClick={() => setEnlarged(true)} className="block w-full" aria-label="Agrandir la photo">
            {/* eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie */}
            <img src={image} alt={photo.title} className="max-h-[22rem] w-full object-contain" />
          </button>
        ) : (
          <p className="p-6 text-center text-muted">Chargement de l&apos;image…</p>
        )}
      </div>

      <div>
        <h3 className="text-sm font-semibold">{photo.title}</h3>
        <p className="text-muted">
          {photo.category_label} · {photo.commune ?? "sans commune"}
          {photo.neighborhood && ` · ${photo.neighborhood}`}
        </p>
      </div>
      {photo.local_name && (
        <p>
          <span className="text-muted">Nom local :</span> {photo.local_name}
          {photo.local_language_label && ` (${photo.local_language_label})`}
        </p>
      )}
      <p className="whitespace-pre-line rounded-md border border-border bg-surface-hover p-2 leading-relaxed">{photo.story}</p>

      <section aria-label="Notes" className="space-y-3 border-t border-border pt-3">
        {CRITERIA.map((criterion) => (
          <fieldset key={criterion.key} disabled={!open || busy}>
            <legend className="mb-1 flex w-full items-baseline justify-between gap-2">
              <span>
                <span className="font-semibold">{criterion.label}</span> <span className="text-muted">· {criterion.hint}</span>
              </span>
              <span className="font-mono text-sm">{draft[criterion.key] ?? "–"}/10</span>
            </legend>
            <div className="grid grid-cols-11 gap-0.5" role="radiogroup" aria-label={criterion.label}>
              {SCALE.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={draft[criterion.key] === value}
                  onClick={() => setDraft((current) => ({ ...current, [criterion.key]: value }))}
                  className={cn(
                    "rounded py-1.5 text-center font-mono transition-colors disabled:cursor-not-allowed",
                    draft[criterion.key] === value ? "bg-accent text-white" : "bg-surface-hover text-muted hover:text-foreground",
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
        ))}

        <div className="flex items-center justify-between gap-2">
          <p className="text-sm">
            Total : <span className="font-mono font-semibold">{complete ? total : "–"}</span>
            <span className="text-muted"> / 30</span>
          </p>
          {open ? (
            <Button icon={Save} variant="primary" disabled={busy || !complete || unchanged} onClick={() => void save()} className="px-3 py-1.5 text-xs">
              {busy ? "Enregistrement…" : photo.my_score ? "Modifier mes notes" : "Enregistrer"}
            </Button>
          ) : (
            <span className="flex items-center gap-1 text-muted">
              <Lock className="size-3.5" aria-hidden />
              Notation fermée
            </span>
          )}
        </div>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <p className="text-muted">
          {open ? "Vous pouvez modifier vos notes tant que la notation est ouverte. Vous ne voyez que vos propres notes." : "Les notes ne peuvent plus être modifiées."}
        </p>
      </section>

      {enlarged && image && (
        <div role="dialog" aria-modal="true" aria-label={photo.title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setEnlarged(false)}>
          <button type="button" className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white" aria-label="Fermer" onClick={() => setEnlarged(false)}>
            <X className="size-5" aria-hidden />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie */}
          <img src={image} alt={photo.title} className="max-h-full max-w-full object-contain" />
        </div>
      )}
    </div>
  );
}

/**
 * « Concours : jury » (jurors): validated photos on the map and in a list, shown without anything
 * about their author. Three whole marks from 0 to 10; after saving, the next photo to score opens.
 */
export function ContestJuryPanel() {
  const [filter, setFilter] = useState<JuryFilter>("to_score");
  const [cityId, setCityId] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const citiesLoader = useCallback((signal: AbortSignal) => listContestCities(signal), []);
  const { state: cities } = useAsync(citiesLoader, 0);
  const listLoader = useCallback((signal: AbortSignal) => listJuryPhotos({ filter, city_id: cityId }, signal), [filter, cityId]);
  const { state: list } = useAsync(listLoader, version);

  const photos: JuryPhoto[] = list.status === "success" ? list.data.data : [];
  const meta = list.status === "success" ? list.data.meta : null;
  const selectPhoto = useCallback((id: number) => {
    setNotice(null);
    setOpenId(id);
  }, []);
  useJuryMapLayers(photos, openId, selectPhoto);

  const opened = photos.find((photo) => photo.id === openId) ?? null;

  const onSaved = (saved: JuryPhoto) => {
    const index = photos.findIndex((photo) => photo.id === saved.id);
    const ordered = [...photos.slice(index + 1), ...photos.slice(0, Math.max(index, 0))];
    const next = ordered.find((photo) => photo.my_score === null);
    setNotice(next ? `Notes enregistrées (${saved.my_score?.total ?? "–"}/30). Photo suivante à noter :` : `Notes enregistrées (${saved.my_score?.total ?? "–"}/30). Plus aucune photo à noter ici.`);
    setOpenId(next?.id ?? null);
    setVersion((value) => value + 1);
  };

  const progress = meta && meta.total > 0 ? Math.round((meta.scored / meta.total) * 100) : 0;

  return (
    <div className="space-y-3">
      {meta && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span>
              <span className="font-semibold">{meta.scored}</span> / {meta.total} photo(s) notée(s)
            </span>
            <StatusBadge tone={meta.judging_open ? "success" : "neutral"}>{meta.judging_open ? "Notation ouverte" : "Notation fermée"}</StatusBadge>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-hover" role="progressbar" aria-valuemin={0} aria-valuemax={meta.total} aria-valuenow={meta.scored} aria-label="Avancement">
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}
      {notice && <p className="rounded-md bg-success/15 px-2 py-1 text-xs text-success">{notice}</p>}

      {opened ? (
        <JuryDetail
          key={`${opened.id}-${opened.my_score?.updated_at ?? "new"}`}
          photo={opened}
          open={meta?.judging_open ?? false}
          onBack={() => {
            setOpenId(null);
            setNotice(null);
          }}
          onSaved={onSaved}
        />
      ) : (
        <>
          <p className="text-xs text-muted">Aucune information sur l&apos;auteur n&apos;est affichée. Sur la carte : en orange les photos à noter, en vert celles que vous avez notées.</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs",
                  filter === option.value ? "border-accent bg-accent text-white" : "border-border text-muted hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <ContestCityPicker cities={cities} value={cityId} onChange={setCityId} />

          {list.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
          {list.status === "error" && <p className="text-xs text-danger">{list.error.message}</p>}
          {list.status === "success" && photos.length === 0 && (
            <p className="text-xs text-muted">{filter === "to_score" ? "Toutes les photos de ce filtre sont notées." : "Aucune photo pour ce filtre."}</p>
          )}
          {photos.length > 0 && (
            <ul className="divide-y divide-border" aria-label="Photos">
              {photos.map((photo) => (
                <li key={photo.id}>
                  <button type="button" onClick={() => selectPhoto(photo.id)} className="flex w-full items-center gap-2.5 py-2 text-left hover:bg-surface-hover">
                    <Thumb url={photo.thumbnail_url} alt={photo.title} />
                    <span className="min-w-0 flex-1 text-xs">
                      <span className="block truncate text-sm font-medium">{photo.title}</span>
                      <span className="block text-muted">
                        {photo.category_label} · {photo.commune ?? "—"}
                        {photo.neighborhood && ` · ${photo.neighborhood}`}
                      </span>
                    </span>
                    {photo.my_score ? (
                      <span className="flex items-center gap-1 text-xs text-success">
                        <CheckCircle2 className="size-3.5" aria-hidden />
                        <span className="font-mono">{photo.my_score.total}/30</span>
                      </span>
                    ) : (
                      <StatusBadge tone="warning">À noter</StatusBadge>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
