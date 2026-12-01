import { CircleAlert } from "lucide-react";

/** "Missing geographic data" state of an area registered without boundaries. */
export function MissingGeometryNotice({ name }: { name: string }) {
  return (
    <div role="status" className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed">
      <p className="flex items-center gap-2 font-medium text-warning">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        Données géographiques manquantes
      </p>
      <p className="mt-2 text-muted">
        Aucune limite n&apos;est enregistrée pour « {name} ». Ajoutez une géométrie issue d&apos;une source vérifiée
        (fichier GeoJSON) : aucune frontière n&apos;est générée automatiquement.
      </p>
    </div>
  );
}
