import { ChevronRight, Crosshair, MousePointerClick, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { AddressDetailsView } from "@/components/addressing/AddressDetailsView";
import { FacilityDetailsView } from "@/components/infrastructure/FacilityDetailsView";
import { DirectionsPanel } from "@/components/map/DirectionsPanel";
import { Button } from "@/components/ui/Button";
import { PanelHeader } from "@/components/ui/PanelHeader";
import { GEO_LEVELS } from "@/config/geography";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { toError } from "@/lib/http";
import { deleteArea } from "@/services/geographyService";
import type { AreaDetails } from "@/types/geography";

import { DataStatusBadge, GeometryBadge } from "./AreaBadges";
import { MissingGeometryNotice } from "./MissingGeometryNotice";
import { ParentCoverageNotice } from "./ParentCoverageNotice";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-1.5">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

const formatNumber = (value: number, digits: number) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: digits });

function AreaDetailsView({ area }: { area: AreaDetails }) {
  const config = GEO_LEVELS[area.level];
  const childConfig = config.child ? GEO_LEVELS[config.child] : null;
  const { select, showChildren, openForm, clearSelection, notifyDataChanged } = useGeography();
  // Same rule as the API: official areas are reserved to administrators.
  const editable = useAuth().canModify(area.data_status);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteArea(area.level, area.id);
      clearSelection();
      notifyDataChanged();
    } catch (error) {
      // 409: children still attached; the API message explains what to do.
      setDeleteError(toError(error).message);
      setConfirmingDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-4">
      <div>
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide" style={{ color: config.color }}>
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: config.color }} aria-hidden />
          {config.label}
        </p>
        <h3 className="mt-1 text-lg font-semibold leading-tight">{area.name}</h3>
        {area.parent && (
          <button
            type="button"
            onClick={() => area.parent && select({ level: area.parent.level, id: area.parent.id })}
            className="mt-0.5 text-xs text-accent hover:underline"
          >
            {GEO_LEVELS[area.parent.level].label} : {area.parent.name}
          </button>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <DataStatusBadge status={area.data_status} />
          <GeometryBadge hasGeometry={area.has_geometry} />
        </div>
      </div>

      {!area.has_geometry && <MissingGeometryNotice name={area.name} located={Boolean(area.label_point)} />}
      <ParentCoverageNotice area={area} />

      <dl className="divide-y divide-border text-xs">
        <Detail label="Code">
          <span className="font-mono">{area.code}</span>
        </Detail>
        <Detail label="Source">{area.source ?? <span className="text-muted">Non renseignée</span>}</Detail>
        {area.area_km2 !== null && <Detail label="Superficie">{formatNumber(area.area_km2, 2)} km²</Detail>}
        {area.bbox && (
          <Detail label="Emprise">
            <span className="font-mono text-[11px]">
              {area.bbox.map((value) => value.toFixed(4)).join(", ")}
            </span>
          </Detail>
        )}
        {!area.bbox && area.label_point && (
          <Detail label="Position">
            <span className="font-mono text-[11px]">
              {area.label_point[1].toFixed(5)}, {area.label_point[0].toFixed(5)}
            </span>
          </Detail>
        )}
        {childConfig && <Detail label={childConfig.plural}>{area.children_count ?? 0}</Detail>}
        <Detail label="Mis à jour">{new Date(area.updated_at).toLocaleString("fr-FR")}</Detail>
      </dl>

      {area.description && <p className="whitespace-pre-line text-xs leading-relaxed text-muted">{area.description}</p>}

      <div className="flex flex-wrap gap-2">
        {(area.has_geometry || area.label_point) && (
          <Button icon={Crosshair} onClick={() => select({ level: area.level, id: area.id }, { fit: true })}>
            Centrer
          </Button>
        )}
        {area.level === "neighborhood" && (area.label_point || area.bbox) && (
          <DirectionsPanel
            name={area.name}
            destination={
              area.label_point
                ? { longitude: area.label_point[0], latitude: area.label_point[1] }
                : { longitude: (area.bbox![0] + area.bbox![2]) / 2, latitude: (area.bbox![1] + area.bbox![3]) / 2 }
            }
          />
        )}
        {editable && (
          <Button icon={Pencil} onClick={() => openForm({ level: area.level, mode: "edit", id: area.id })}>
            Modifier
          </Button>
        )}
        {childConfig && (
          <Button icon={ChevronRight} onClick={() => showChildren(area)}>
            {childConfig.plural}
          </Button>
        )}
        {editable && (
          <Button icon={Trash2} variant="ghost" className="text-danger" onClick={() => setConfirmingDelete(true)}>
            Supprimer
          </Button>
        )}
      </div>

      {editable && confirmingDelete && (
        <div role="alertdialog" aria-label="Confirmer la suppression" className="space-y-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs">
          <p>
            Supprimer définitivement « {area.name} » ? Cette action est irréversible.
            {childConfig && (area.children_count ?? 0) > 0 && (
              <> Elle sera refusée tant que des {childConfig.plural.toLowerCase()} y sont rattachés.</>
            )}
          </p>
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

/** Right-hand panel showing the selected administrative area or facility. */
export function SelectionPanel({ onClose }: { onClose: () => void }) {
  const { selection, selectedArea, selectedFacilityId, selectedFacility, selectedAddressId, selectedAddress } = useGeography();
  const area = selectedArea.status === "success" ? selectedArea.data : null;
  // Ignore the previous selection while the new one is loading.
  const current = area && selection && area.level === selection.level && area.id === selection.id ? area : null;
  const facility =
    selectedFacility.status === "success" && selectedFacility.data?.id === selectedFacilityId ? selectedFacility.data : null;
  const address =
    selectedAddress.status === "success" && selectedAddress.data?.id === selectedAddressId ? selectedAddress.data : null;

  return (
    <>
      <PanelHeader
        title="Informations"
        subtitle={
          selectedAddressId !== null ? "Adresse sélectionnée" : selectedFacilityId !== null ? "Équipement sélectionné" : "Zone géographique sélectionnée"
        }
        onClose={onClose}
      />
      {selectedAddressId !== null ? (
        address ? (
          <AddressDetailsView key={address.id} address={address} />
        ) : selectedAddress.status === "error" ? (
          <p role="alert" className="p-4 text-xs text-danger">
            Impossible de charger l&apos;adresse : {selectedAddress.error.message}
          </p>
        ) : (
          <p className="p-4 text-xs text-muted">Chargement…</p>
        )
      ) : selectedFacilityId !== null ? (
        facility ? (
          <FacilityDetailsView key={facility.id} facility={facility} />
        ) : selectedFacility.status === "error" ? (
          <p role="alert" className="p-4 text-xs text-danger">
            Impossible de charger l&apos;équipement : {selectedFacility.error.message}
          </p>
        ) : (
          <p className="p-4 text-xs text-muted">Chargement…</p>
        )
      ) : current ? (
        <AreaDetailsView key={`${current.level}-${current.id}`} area={current} />
      ) : selection && selectedArea.status === "error" ? (
        <p role="alert" className="p-4 text-xs text-danger">
          Impossible de charger la zone : {selectedArea.error.message}
        </p>
      ) : selection ? (
        <p className="p-4 text-xs text-muted">Chargement…</p>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-surface-hover text-muted">
            <MousePointerClick className="size-5" aria-hidden />
          </span>
          <p className="text-sm font-medium">Aucune zone sélectionnée</p>
          <p className="text-xs leading-relaxed text-muted">
            Cliquez sur une région, une commune, un quartier, une maison ou un équipement sur la carte, ou choisissez-en un dans les
            listes ou la recherche.
          </p>
        </div>
      )}
    </>
  );
}
