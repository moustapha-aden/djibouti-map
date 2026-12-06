"use client";

import { Camera, Crosshair, LocateFixed } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useBestPosition } from "@/hooks/useBestPosition";
import { checkPosition } from "@/lib/contest/geo";
import { cn } from "@/lib/cn";
import { toError } from "@/lib/http";
import type { ContestTerritory, ShotPosition } from "@/types/contest";

/** Longest side of the photo sent (the canvas re-encoding also drops every EXIF tag). */
export const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.85;

export interface Shot {
  blob: Blob;
  url: string;
  position: ShotPosition;
}

function cameraMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === "NotAllowedError") return "L'accès à l'appareil photo est refusé : autorise-le dans les réglages du navigateur.";
  if (error instanceof DOMException && error.name === "NotFoundError") return "Aucun appareil photo n'a été trouvé sur cet appareil.";
  return "L'appareil photo ne peut pas être ouvert sur cet appareil.";
}

function toJpeg(video: HTMLVideoElement): Promise<Blob> {
  const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("La photo n'a pas pu être enregistrée."))), "image/jpeg", JPEG_QUALITY));
}

interface CameraPanelProps {
  territory: ContestTerritory;
  /** Photos still on the phone, counted in the cap; null = no cap (new shot of a correction). */
  queued: number | null;
  onShot: (shot: Shot) => void;
  /** Opens the camera at once (e.g. « Reprendre la photo »). */
  autoStart?: boolean;
}

/**
 * Camera opened in the page (rear lens, no gallery: the photo is taken on the spot) beside
 * the GPS measure. The shutter only works where the photo would be accepted (sector, excluded
 * zones, cap): the server checks again anyway.
 */
export function CameraPanel({ territory, queued, onShot, autoStart = false }: CameraPanelProps) {
  const { position, restart } = useBestPosition();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [flash, setFlash] = useState(false);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("L'appareil photo n'est accessible que sur une page sécurisée (HTTPS) d'un navigateur récent.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
    } catch (failure) {
      setCameraError(cameraMessage(failure));
    }
  }, []);

  useEffect(() => {
    if (autoStart) queueMicrotask(() => void startCamera());
    return stopCamera;
  }, [autoStart, startCamera, stopCamera]);

  const best = position.best;
  const sector = territory.sector;
  const check = best ? checkPosition(territory, best.longitude, best.latitude, queued) : null;
  const canShoot = cameraOn && check?.ok === true && position.status !== "error";

  const takePhoto = async () => {
    const video = videoRef.current;
    if (!video || !best || !canShoot) return;
    try {
      const blob = await toJpeg(video);
      setFlash(true);
      window.setTimeout(() => setFlash(false), 450);
      stopCamera();
      onShot({
        blob,
        url: URL.createObjectURL(blob),
        position: { longitude: best.longitude, latitude: best.latitude, accuracy_m: best.accuracy, captured_at: new Date().toISOString() },
      });
    } catch (failure) {
      setCameraError(toError(failure).message);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
      <div className="relative aspect-[3/4] max-h-[70dvh] w-full overflow-hidden rounded-xl bg-heritage-ink sm:aspect-video">
        <video ref={videoRef} playsInline muted className={cn("h-full w-full object-cover", !cameraOn && "hidden")} aria-label="Aperçu de l'appareil photo" />
        {!cameraOn && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <Camera className="size-10" aria-hidden />
            <button type="button" onClick={() => void startCamera()} className="rounded-full bg-heritage-green px-5 py-2.5 font-semibold hover:bg-heritage-green-deep">
              Ouvrir l&apos;appareil photo
            </button>
            {cameraError && (
              <p role="alert" className="max-w-sm text-sm text-white/85">
                {cameraError}
              </p>
            )}
          </div>
        )}
        {flash && <div className="heritage-flash pointer-events-none absolute inset-0 bg-white motion-reduce:hidden" aria-hidden />}
        {cameraOn && (
          <button
            type="button"
            onClick={() => void takePhoto()}
            disabled={!canShoot}
            aria-label="Prendre la photo"
            className="absolute bottom-4 left-1/2 flex size-16 -translate-x-1/2 items-center justify-center rounded-full border-4 border-white bg-white/30 disabled:opacity-40"
          >
            <span className="size-11 rounded-full bg-white" />
          </button>
        )}
      </div>

      <aside className="space-y-3 text-sm" aria-label="Position">
        <div className="rounded-lg border border-heritage-sand bg-white p-3">
          <p className="flex items-center gap-1.5 font-semibold">
            <LocateFixed className="size-4 text-heritage-sky-deep" aria-hidden />
            Position
          </p>
          {position.status === "searching" && <p className="mt-1 text-heritage-ink/70">{best ? `Mesure en cours… précision ${Math.round(best.accuracy)} m` : "Recherche du GPS…"}</p>}
          {position.status === "ready" && <p className="mt-1 text-heritage-ink/70">Précision {Math.round(position.best.accuracy)} m</p>}
          {position.status === "error" && (
            <p role="alert" className="mt-1 text-heritage-red">
              {position.message}
            </p>
          )}
          {check && (
            <p role="status" className={cn("mt-2 rounded-md p-2", check.ok ? "bg-heritage-green/10 text-heritage-green-deep" : "bg-heritage-red/10 text-heritage-red")}>
              {check.ok && sector ? `Tu es dans ton secteur ${sector.code} · ${sector.name}.` : !check.ok ? check.message : null}
            </p>
          )}
          <button type="button" onClick={restart} className="mt-2 flex items-center gap-1.5 text-heritage-sky-deep underline">
            <Crosshair className="size-4" aria-hidden />
            Mesurer à nouveau
          </button>
        </div>
        <p className="text-heritage-ink/60">
          La photo est prise dans l&apos;application, sans accès à la galerie. Elle est réduite à {MAX_SIDE} px et ne garde aucune donnée de l&apos;appareil.
        </p>
      </aside>
    </div>
  );
}
