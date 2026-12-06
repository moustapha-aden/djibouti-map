import { CircleAlert } from "lucide-react";

import { useAuth } from "@/hooks/useAuth";

/**
 * "Missing geographic data" state of an area registered without boundaries.
 * `located`: its position is known (e.g. OpenStreetMap), only the limits are missing.
 */
export function MissingGeometryNotice({ name, located = false }: { name: string; located?: boolean }) {
  const { user } = useAuth();

  // Visitors: a plain statement, without the editing instructions meant for staff.
  if (!user) {
    return (
      <p role="status" className="rounded-lg border border-border bg-surface-hover/50 p-3 text-xs leading-relaxed text-muted">
        {located
          ? `« ${name} » est placé sur la carte ; ses limites ne sont pas encore disponibles.`
          : `Les limites de « ${name} » ne sont pas encore disponibles sur la carte.`}
      </p>
    );
  }

  return (
    <div role="status" className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed">
      <p className="flex items-center gap-2 font-medium text-warning">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        Données géographiques manquantes
      </p>
      <p className="mt-2 text-muted">
        {located && <>La position de « {name} » est connue (point sur la carte), mais pas ses limites. </>}
        Aucune limite n&apos;est enregistrée pour « {name} ». Ajoutez-la avec « Modifier » : fichier GeoJSON d&apos;une
        source vérifiée, ou contour dessiné sur la carte d&apos;après votre connaissance du terrain. Aucune frontière
        n&apos;est générée automatiquement.
      </p>
    </div>
  );
}
