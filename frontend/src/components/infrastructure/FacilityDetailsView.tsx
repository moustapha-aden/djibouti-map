import { Crosshair, Pencil, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { DataStatusBadge } from "@/components/geography/AreaBadges";
import { DirectionsPanel } from "@/components/map/DirectionsPanel";
import { Button } from "@/components/ui/Button";
import { GEO_LEVELS } from "@/config/geography";
import { UNNAMED_FACILITY } from "@/config/infrastructure";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { toError } from "@/lib/http";
import { deleteFacility } from "@/services/infrastructureService";
import type { GeoLevel } from "@/types/geography";
import type { FacilityDetails } from "@/types/infrastructure";

import { FacilityCategoryBadge } from "./FacilityCategoryBadge";

const AREA_LEVELS: readonly GeoLevel[] = ["neighborhood", "district", "region"];

/** Human labels of the metadata keys copied from the source. */
const METADATA_LABELS: Record<string, string> = {
  operator: "Gestionnaire",
  phone: "Téléphone",
  "contact:phone": "Téléphone",
  website: "Site web",
  "contact:website": "Site web",
  opening_hours: "Horaires",
  religion: "Religion",
  denomination: "Confession",
  "healthcare:speciality": "Spécialité",
  "isced:level": "Niveau (ISCED)",
  capacity: "Capacité",
  beds: "Lits",
  "name:ar": "Nom (arabe)",
  "name:en": "Nom (anglais)",
  wikidata: "Wikidata",
  osm_type: "Type d'objet OSM",
  osm_id: "Identifiant OSM",
  osm_name: "Nom original (OSM)",
  imported_at: "Date d'import",
  osm_snapshot: "Instantané OSM",
  review: "À vérifier",
};

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-1.5">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right">{children}</dd>
    </div>
  );
}

export function FacilityDetailsView({ facility }: { facility: FacilityDetails }) {
  const { selectFacility, select, openFacilityForm, clearSelection, notifyDataChanged } = useGeography();
  // Same rule as the API: official facilities are reserved to administrators.
  const editable = useAuth().canModify(facility.data_status);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteFacility(facility.id);
      clearSelection();
      notifyDataChanged();
    } catch (error) {
      setDeleteError(toError(error).message);
      setConfirmingDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const containingAreas = AREA_LEVELS.map((level) => ({ level, area: facility.areas[level] })).filter(
    (entry) => entry.area !== null,
  );
  const osmLink = facility.external_ref?.startsWith("osm:")
    ? `https://www.openstreetmap.org/${facility.external_ref.slice(4)}`
    : null;

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-4">
      <div>
        <FacilityCategoryBadge category={facility.category} />
        <h3 className={`mt-2 text-lg font-semibold leading-tight ${facility.name ? "" : "italic text-muted"}`}>
          {facility.name ?? UNNAMED_FACILITY}
        </h3>
        {facility.subcategory && <p className="text-xs text-muted">{facility.subcategory}</p>}
        <div className="mt-2">
          <DataStatusBadge status={facility.data_status} />
        </div>
      </div>

      <dl className="divide-y divide-border text-xs">
        <Detail label="Rattachement">
          {containingAreas.length === 0 ? (
            <span className="text-muted">Hors des limites enregistrées</span>
          ) : (
            <span className="flex flex-col items-end gap-0.5">
              {containingAreas.map(({ level, area }) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => area && select({ level, id: area.id })}
                  className="text-accent hover:underline"
                >
                  {GEO_LEVELS[level].label} : {area?.name}
                </button>
              ))}
            </span>
          )}
        </Detail>
        {facility.address && <Detail label="Adresse">{facility.address}</Detail>}
        <Detail label="Coordonnées">
          <span className="font-mono text-[11px]">
            {facility.location.latitude.toFixed(5)}° N, {facility.location.longitude.toFixed(5)}° E
          </span>
        </Detail>
        {Object.entries(facility.metadata).map(([key, value]) => (
          <Detail key={key} label={METADATA_LABELS[key] ?? key}>
            {value}
          </Detail>
        ))}
        <Detail label="Source">
          {facility.source ?? <span className="text-muted">Non renseignée</span>}
          {osmLink && (
            <a href={osmLink} target="_blank" rel="noopener noreferrer" className="mt-0.5 block text-accent hover:underline">
              Voir sur OpenStreetMap
            </a>
          )}
        </Detail>
        <Detail label="Mis à jour">{new Date(facility.updated_at).toLocaleString("fr-FR")}</Detail>
      </dl>

      {facility.description && <p className="whitespace-pre-line text-xs leading-relaxed text-muted">{facility.description}</p>}

      <div className="flex flex-wrap gap-2">
        <Button icon={Crosshair} onClick={() => selectFacility(facility.id, { fit: true })}>
          Centrer
        </Button>
        <DirectionsPanel destination={facility.location} name={facility.name ?? "cet équipement"} />
        {editable && (
          <>
            <Button icon={Pencil} onClick={() => openFacilityForm({ mode: "edit", id: facility.id })}>
              Modifier
            </Button>
            <Button icon={Trash2} variant="ghost" className="text-danger" onClick={() => setConfirmingDelete(true)}>
              Supprimer
            </Button>
          </>
        )}
      </div>

      {editable && confirmingDelete && (
        <div role="alertdialog" aria-label="Confirmer la suppression" className="space-y-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs">
          <p>Supprimer définitivement « {facility.name ?? UNNAMED_FACILITY} » ? Cette action est irréversible.</p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setConfirmingDelete(false)} disabled={deleting}>
              Annuler
            </Button>
            <Button variant="danger" icon={Trash2} onClick={() => void handleDelete()} disabled={deleting}>
              {deleting ? "Suppression…" : "Supprimer"}
            </Button>
          </div>
        </div>
      )}
      {deleteError && (
        <p role="alert" className="text-xs text-danger">
          {deleteError}
        </p>
      )}
    </div>
  );
}
