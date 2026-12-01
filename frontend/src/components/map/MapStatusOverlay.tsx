import { CircleAlert, LoaderCircle, RefreshCw, X } from "lucide-react";

import { IconButton } from "@/components/ui/IconButton";
import type { MapLoadState } from "@/types/map";

interface MapStatusOverlayProps {
  loadState: MapLoadState;
  onRetry: () => void;
  onDismissWarning: () => void;
}

/** Loading, fatal error and degraded states of the base map. */
export function MapStatusOverlay({ loadState, onRetry, onDismissWarning }: MapStatusOverlayProps) {
  switch (loadState.status) {
    case "ready":
      return null;

    case "loading":
      return (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-canvas/60">
          <p role="status" className="flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm shadow-lg">
            <LoaderCircle className="size-4 animate-spin text-accent" aria-hidden />
            Chargement du fond cartographique…
          </p>
        </div>
      );

    case "error":
      return (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-canvas p-6">
          <div role="alert" className="max-w-sm rounded-xl border border-danger/30 bg-surface p-6 text-center shadow-xl">
            <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger/15 text-danger">
              <CircleAlert className="size-5" aria-hidden />
            </span>
            <p className="mt-3 text-sm font-semibold">Carte indisponible</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {loadState.message} Vérifiez votre connexion internet puis réessayez.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-canvas hover:bg-accent/90"
            >
              <RefreshCw className="size-4" aria-hidden />
              Réessayer
            </button>
          </div>
        </div>
      );

    case "degraded":
      return (
        <div
          role="status"
          className="absolute bottom-10 left-1/2 z-10 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-2 rounded-lg border border-warning/30 bg-surface/95 py-1 pl-3 pr-1 text-xs shadow-lg backdrop-blur"
        >
          <CircleAlert className="size-4 shrink-0 text-warning" aria-hidden />
          <span className="flex-1">{loadState.sources.join(", ")} : certaines tuiles n&apos;ont pas pu être chargées.</span>
          <IconButton label="Masquer l'avertissement" icon={X} onClick={onDismissWarning} />
        </div>
      );
  }
}
