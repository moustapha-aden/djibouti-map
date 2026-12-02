"use client";

import { Camera, CheckCircle2, CloudOff, Crosshair, LocateFixed, RefreshCw, Save, Send, Trash2, Wifi } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { LOGIN_PATH, useAuth } from "@/hooks/useAuth";
import { HttpError, toError } from "@/lib/http";
import {
  compressPhoto,
  deleteDraft,
  listDrafts,
  newClientUuid,
  OFFLINE_PROFILE_KEY,
  readCache,
  saveDraft,
  writeCache,
  type OfflineProfile,
} from "@/lib/offline/surveyStore";
import { listStreets, sendSurvey } from "@/services/addressingService";
import type { Street, SurveyDraft } from "@/types/addressing";

const STREETS_CACHE_KEY = "streets";

interface Fix {
  longitude: number;
  latitude: number;
  accuracy: number;
}

function subscribeToConnectivity(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Browser connectivity (navigator.onLine), true while rendering on the server. */
function useOnline(): boolean {
  return useSyncExternalStore(subscribeToConnectivity, () => navigator.onLine, () => true);
}

/** Live GPS position (high accuracy) while the page is open. */
function useGps() {
  const [fix, setFix] = useState<Fix | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const supported = typeof navigator === "undefined" || "geolocation" in navigator;
  const error = supported ? failure : "Cet appareil ne fournit pas de position GPS.";

  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    const setError = setFailure;
    const id = navigator.geolocation.watchPosition(
      (position) => {
        setError(null);
        setFix({ longitude: position.coords.longitude, latitude: position.coords.latitude, accuracy: position.coords.accuracy });
      },
      (failure) =>
        setError(
          failure.code === failure.PERMISSION_DENIED
            ? "Accès à la position refusé : autorisez la localisation pour ce site."
            : "Position GPS indisponible : placez-vous à découvert.",
        ),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  return { fix, error };
}

function accuracyTone(accuracy: number): string {
  if (accuracy <= 10) return "text-success";
  if (accuracy <= 30) return "text-warning";
  return "text-danger";
}

/**
 * Mobile field survey (/terrain): GPS point of the door, street, number, notes and photo.
 * Works without network: surveys stay on the phone (IndexedDB) and are sent later.
 */
export function FieldCapture() {
  const { status, user, can, apiReachable } = useAuth();
  const [offlineProfile, setOfflineProfile] = useState<OfflineProfile | null>(null);
  const online = useOnline();
  const { fix, error: gpsError } = useGps();

  const [streets, setStreets] = useState<Street[]>([]);
  const [streetsFrom, setStreetsFrom] = useState<"network" | "cache" | null>(null);
  const [drafts, setDrafts] = useState<SurveyDraft[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [capturedFix, setCapturedFix] = useState<Fix | null>(null);
  const [streetId, setStreetId] = useState<number | null>(null);
  const [number, setNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const reloadDrafts = useCallback(async () => {
    try {
      setDrafts(await listDrafts());
    } catch (failure) {
      setStorageError(toError(failure).message);
    }
  }, []);

  // Online: remember who is surveying, so that the page still works after an offline reload.
  useEffect(() => {
    if (user && user.is_active && user.permissions.collect_addresses) {
      writeCache(OFFLINE_PROFILE_KEY, { name: user.name, role_label: user.role_label } satisfies OfflineProfile).catch(() => undefined);
    }
  }, [user]);

  // Offline (API unreachable): use the profile remembered on this phone. Sending still needs a valid session.
  useEffect(() => {
    if (status !== "ready" || user || apiReachable) return;
    let current = true;
    readCache<OfflineProfile | null>(OFFLINE_PROFILE_KEY).then(
      (profile) => current && setOfflineProfile(profile ?? null),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [status, user, apiReachable]);

  // Offline page loads: cache of the page and its scripts (production only).
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/terrain" }).catch(() => undefined);
  }, []);

  useEffect(() => {
    let current = true;
    listDrafts().then(
      (stored) => current && setDrafts(stored),
      (failure: unknown) => current && setStorageError(toError(failure).message),
    );
    return () => {
      current = false;
    };
  }, []);

  // Streets: from the API when online (then cached), from the phone otherwise.
  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const fresh = await listStreets();
        await writeCache(STREETS_CACHE_KEY, fresh).catch(() => undefined);
        if (current) {
          setStreets(fresh);
          setStreetsFrom("network");
        }
      } catch {
        const cached = await readCache<Street[]>(STREETS_CACHE_KEY).catch(() => undefined);
        if (current && cached) {
          setStreets(cached);
          setStreetsFrom("cache");
        }
      }
    };
    void load();
    return () => {
      current = false;
    };
  }, [online]);

  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressPhoto(file);
      setPhoto(compressed);
      setPhotoPreview(URL.createObjectURL(compressed));
    } catch (failure) {
      setFormMessage(toError(failure).message);
    }
  };

  const resetForm = () => {
    setCapturedFix(null);
    setNumber("");
    setNotes("");
    setPhoto(null);
    setPhotoPreview(null);
    if (photoInputRef.current) photoInputRef.current.value = "";
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setFormMessage(null);
    const point = capturedFix ?? fix;
    if (!point) {
      setFormMessage("Attendez la position GPS (ou appuyez sur « Fixer la position » devant la porte).");
      return;
    }
    const draft: SurveyDraft = {
      client_uuid: newClientUuid(),
      street_id: streetId,
      number: number.trim(),
      longitude: point.longitude,
      latitude: point.latitude,
      accuracy_m: Math.round(point.accuracy * 10) / 10,
      notes: notes.trim(),
      surveyed_at: new Date().toISOString(),
      photo,
      sync: { state: "pending" },
    };
    try {
      await saveDraft(draft);
      resetForm();
      setFormMessage("Relevé enregistré sur le téléphone.");
      await reloadDrafts();
    } catch (failure) {
      setFormMessage(`Enregistrement local impossible : ${toError(failure).message}`);
    }
  };

  /** Sends pending surveys one by one; already received surveys are recognised by the API. */
  const sendAll = async () => {
    setSending(true);
    setSyncMessage(null);
    setSessionExpired(false);
    let sent = 0;
    for (const draft of drafts.filter((item) => item.sync.state !== "sent")) {
      try {
        const address = await sendSurvey(draft);
        await saveDraft({ ...draft, sync: { state: "sent", addressId: address.id } });
        sent += 1;
      } catch (failure) {
        if (failure instanceof HttpError && (failure.status === 401 || failure.status === 419)) {
          setSessionExpired(true);
          break;
        }
        if (failure instanceof TypeError) {
          setSyncMessage("Réseau indisponible : les relevés restent sur le téléphone.");
          break;
        }
        const details = failure instanceof HttpError ? Object.values(failure.fieldErrors).flat().join(" ") || failure.message : toError(failure).message;
        await saveDraft({ ...draft, sync: { state: "error", message: details } });
      }
    }
    await reloadDrafts();
    setSending(false);
    if (sent > 0) setSyncMessage(`${sent} relevé(s) envoyé(s), en attente de validation par un gestionnaire.`);
  };

  const clearSent = async () => {
    for (const draft of drafts.filter((item) => item.sync.state === "sent")) await deleteDraft(draft.client_uuid);
    await reloadDrafts();
  };

  if (status === "loading") return <Shell><p className="text-sm text-muted">Vérification de la session…</p></Shell>;
  const agent = user ? { name: user.name, role_label: user.role_label } : offlineProfile;
  if (!agent) {
    return (
      <Shell>
        <p className="text-sm">
          {apiReachable
            ? "Connectez-vous avec un compte agent de terrain."
            : "Hors ligne : connectez-vous une première fois avec le réseau sur ce téléphone pour pouvoir travailler sans connexion."}
        </p>
        <Link href={`${LOGIN_PATH}?next=/terrain`} className="inline-block rounded-md bg-accent px-3 py-2 text-sm font-medium text-canvas">
          Connexion
        </Link>
      </Shell>
    );
  }
  if (user && !can("collect_addresses")) {
    return (
      <Shell>
        <p className="text-sm">Votre rôle ({user.role_label}) ne permet pas de relever des adresses.</p>
        <Link href="/" className="text-sm text-accent hover:underline">
          Retour à la carte
        </Link>
      </Shell>
    );
  }

  const pending = drafts.filter((draft) => draft.sync.state !== "sent");
  const point = capturedFix ?? fix;

  return (
    <Shell>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate text-muted">
          {agent.name} · {agent.role_label}
          {!user && " · profil hors ligne"}
        </span>
        <span className={`flex items-center gap-1 font-medium ${online ? "text-success" : "text-warning"}`} role="status">
          {online ? <Wifi className="size-3.5" aria-hidden /> : <CloudOff className="size-3.5" aria-hidden />}
          {online ? "En ligne" : "Hors ligne"}
        </span>
      </div>

      <form onSubmit={(event) => void handleSave(event)} className="space-y-3 rounded-xl border border-border bg-surface p-3" noValidate aria-label="Nouveau relevé">
        <h2 className="text-sm font-semibold">Nouveau relevé</h2>

        <div className="rounded-lg border border-border p-2.5 text-xs" aria-live="polite">
          {point ? (
            <p>
              <span className="font-mono">
                {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}
              </span>{" "}
              · précision <span className={`font-semibold ${accuracyTone(point.accuracy)}`}>± {Math.round(point.accuracy)} m</span>
              {capturedFix && <span className="text-accent"> · position fixée</span>}
            </p>
          ) : (
            <p className="text-muted">{gpsError ?? "Recherche de la position GPS…"}</p>
          )}
          <div className="mt-2 flex gap-2">
            <Button icon={Crosshair} disabled={!fix} onClick={() => fix && setCapturedFix(fix)} className="flex-1">
              Fixer la position
            </Button>
            {capturedFix && (
              <Button icon={LocateFixed} variant="ghost" onClick={() => setCapturedFix(null)}>
                Suivre
              </Button>
            )}
          </div>
          {point && point.accuracy > 30 && <p className="mt-1 text-warning">Précision faible : attendez quelques secondes à découvert.</p>}
        </div>

        <FormField label="Rue" hint={streetsFrom === "cache" ? "Liste enregistrée sur le téléphone (hors ligne)." : streets.length === 0 ? "Aucune rue enregistrée : laissez vide, le gestionnaire rattachera l'adresse." : undefined}>
          {(control) => (
            <select {...control} value={streetId ?? ""} onChange={(event) => setStreetId(event.target.value ? Number(event.target.value) : null)} className={INPUT_CLASS}>
              <option value="">— Rue inconnue —</option>
              {streets.map((street) => (
                <option key={street.id} value={street.id}>
                  {street.name} ({street.code})
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField label="Numéro" hint="Ex. « 12 », « 12 bis ». Laissez vide si la porte n'a pas encore de numéro.">
          {(control) => <input {...control} value={number} onChange={(event) => setNumber(event.target.value)} inputMode="text" maxLength={20} className={INPUT_CLASS} />}
        </FormField>
        <FormField label="Remarques" hint="Repère visuel de la porte. Aucune information sur les occupants.">
          {(control) => <textarea {...control} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} rows={2} className={INPUT_CLASS} />}
        </FormField>

        <div className="space-y-2">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted hover:bg-surface-hover">
            <Camera className="size-4" aria-hidden />
            {photo ? "Changer la photo de la porte" : "Photo de la porte"}
            <input ref={photoInputRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => void handlePhoto(event.target.files?.[0])} />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, not an optimisable asset */}
          {photoPreview && <img src={photoPreview} alt="Aperçu de la photo de la porte" className="max-h-40 w-full rounded-md object-cover" />}
        </div>

        {formMessage && (
          <p role="status" className="text-xs text-muted">
            {formMessage}
          </p>
        )}
        <Button type="submit" variant="primary" icon={Save} className="w-full">
          Enregistrer le relevé
        </Button>
      </form>

      <section className="space-y-2 rounded-xl border border-border bg-surface p-3" aria-label="Relevés du téléphone">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Relevés du téléphone</h2>
          <Button icon={sending ? RefreshCw : Send} variant="primary" disabled={!online || sending || pending.length === 0} onClick={() => void sendAll()}>
            {sending ? "Envoi…" : `Envoyer (${pending.length})`}
          </Button>
        </div>
        {!online && pending.length > 0 && <p className="text-xs text-warning">Hors ligne : les relevés seront envoyés au retour du réseau.</p>}
        {sessionExpired && (
          <p role="alert" className="text-xs text-danger">
            Session expirée.{" "}
            <Link href={`${LOGIN_PATH}?next=/terrain`} className="underline">
              Reconnectez-vous
            </Link>{" "}
            : les relevés restent sur le téléphone.
          </p>
        )}
        {syncMessage && (
          <p role="status" className="text-xs text-muted">
            {syncMessage}
          </p>
        )}
        {storageError && (
          <p role="alert" className="text-xs text-danger">
            {storageError}
          </p>
        )}
        {drafts.length === 0 ? (
          <p className="text-xs text-muted">Aucun relevé enregistré.</p>
        ) : (
          <ul className="divide-y divide-border" aria-label="Relevés">
            {drafts.map((draft) => {
              const street = streets.find((item) => item.id === draft.street_id);
              return (
                <li key={draft.client_uuid} className="flex items-start justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium">{[draft.number, street?.name].filter(Boolean).join(" ") || "Adresse sans numéro"}</p>
                    <p className="text-muted">
                      {new Date(draft.surveyed_at).toLocaleString("fr-FR")} · ± {Math.round(draft.accuracy_m ?? 0)} m{draft.photo ? " · photo" : ""}
                    </p>
                    {draft.sync.state === "sent" && (
                      <p className="flex items-center gap-1 text-success">
                        <CheckCircle2 className="size-3.5" aria-hidden /> Envoyé (n° {draft.sync.addressId})
                      </p>
                    )}
                    {draft.sync.state === "error" && <p className="text-danger">Refusé : {draft.sync.message}</p>}
                  </div>
                  {draft.sync.state !== "sent" && (
                    <button
                      type="button"
                      aria-label="Supprimer ce relevé du téléphone"
                      onClick={() => void deleteDraft(draft.client_uuid).then(reloadDrafts)}
                      className="shrink-0 rounded p-1 text-muted hover:text-danger"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {drafts.some((draft) => draft.sync.state === "sent") && (
          <Button variant="ghost" onClick={() => void clearSent()} className="w-full text-xs">
            Retirer les relevés déjà envoyés
          </Button>
        )}
      </section>

      <Link href="/" className="block text-center text-xs text-accent hover:underline">
        Ouvrir la carte
      </Link>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="h-dvh overflow-y-auto bg-canvas text-foreground">
      <div className="mx-auto max-w-md space-y-3 p-4">
        <h1 className="text-base font-semibold">Saisie terrain · adressage</h1>
        {children}
      </div>
    </main>
  );
}
