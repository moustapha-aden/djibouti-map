import { Crosshair, Save } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { DATA_STATUSES } from "@/config/geography";
import { FACILITY_CATEGORIES, FACILITY_CATEGORY_IDS } from "@/config/infrastructure";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { HttpError, toError } from "@/lib/http";
import { createFacility, updateFacility } from "@/services/infrastructureService";
import type { DataStatus } from "@/types/geography";
import type { FacilityCategory, FacilityDetails, FacilityPayload } from "@/types/infrastructure";

/** Create / edit form of a facility. The position is typed or picked on the map. */
export function FacilityForm({ facility }: { facility?: FacilityDetails }) {
  const { closeFacilityForm, notifyDataChanged, selectFacility, pickLocation, cancelPickLocation, isPickingLocation } =
    useGeography();
  // The "official" status is reserved to administrators (also enforced by the API).
  const canCertify = useAuth().can("certify_data");

  const [name, setName] = useState(facility?.name ?? "");
  const [category, setCategory] = useState<FacilityCategory>(facility?.category ?? "education");
  const [subcategory, setSubcategory] = useState(facility?.subcategory ?? "");
  const [address, setAddress] = useState(facility?.address ?? "");
  const [description, setDescription] = useState(facility?.description ?? "");
  const [dataStatus, setDataStatus] = useState<DataStatus>(facility?.data_status ?? "pending");
  const [source, setSource] = useState(facility?.source ?? "");
  const [longitude, setLongitude] = useState(facility ? String(facility.location.longitude) : "");
  const [latitude, setLatitude] = useState(facility ? String(facility.location.latitude) : "");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const startPicking = () =>
    pickLocation(({ longitude: lng, latitude: lat }) => {
      setLongitude(lng.toFixed(6));
      setLatitude(lat.toFixed(6));
    });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    const payload: FacilityPayload = {
      name: name.trim(),
      category,
      subcategory: subcategory.trim() || null,
      address: address.trim() || null,
      description: description.trim() || null,
      data_status: dataStatus,
      source: source.trim() || null,
      ...(longitude.trim() ? { longitude: Number(longitude) } : {}),
      ...(latitude.trim() ? { latitude: Number(latitude) } : {}),
    };

    try {
      const saved = facility ? await updateFacility(facility.id, payload) : await createFacility(payload);
      notifyDataChanged();
      closeFacilityForm();
      selectFacility(saved.id);
    } catch (error) {
      if (error instanceof HttpError && error.status === 422) {
        setFieldErrors(error.fieldErrors);
        setFormError("Certains champs sont invalides.");
      } else {
        setFormError(toError(error).message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3" noValidate>
      <h3 className="text-sm font-semibold">
        {facility ? `Modifier « ${facility.name ?? "équipement sans nom"} »` : "Nouvel équipement"}
      </h3>

      <FormField label="Nom" required errors={fieldErrors.name}>
        {(control) => <input {...control} className={INPUT_CLASS} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />}
      </FormField>

      <div className="grid grid-cols-2 gap-2">
        <FormField label="Catégorie" required errors={fieldErrors.category}>
          {(control) => (
            <select {...control} className={INPUT_CLASS} value={category} onChange={(e) => setCategory(e.target.value as FacilityCategory)}>
              {FACILITY_CATEGORY_IDS.map((id) => (
                <option key={id} value={id}>
                  {FACILITY_CATEGORIES[id].label}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField label="Type" hint="Ex. : école, clinique" errors={fieldErrors.subcategory}>
          {(control) => (
            <input {...control} className={INPUT_CLASS} value={subcategory} maxLength={50} onChange={(e) => setSubcategory(e.target.value)} />
          )}
        </FormField>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-muted">
          Position (WGS 84) <span className="text-danger">*</span>
        </legend>
        <div className="grid grid-cols-2 gap-2">
          <FormField label="Longitude" errors={fieldErrors.longitude}>
            {(control) => (
              <input {...control} inputMode="decimal" className={INPUT_CLASS} value={longitude} placeholder="43.145" onChange={(e) => setLongitude(e.target.value)} />
            )}
          </FormField>
          <FormField label="Latitude" errors={fieldErrors.latitude}>
            {(control) => (
              <input {...control} inputMode="decimal" className={INPUT_CLASS} value={latitude} placeholder="11.589" onChange={(e) => setLatitude(e.target.value)} />
            )}
          </FormField>
        </div>
        {isPickingLocation ? (
          <div role="status" className="flex items-center justify-between gap-2 rounded-md bg-accent/10 px-3 py-2 text-xs text-accent">
            Cliquez sur la carte à l&apos;emplacement réel de l&apos;équipement.
            <button type="button" onClick={cancelPickLocation} className="underline">
              Annuler
            </button>
          </div>
        ) : (
          <Button icon={Crosshair} onClick={startPicking} className="w-full">
            Placer sur la carte
          </Button>
        )}
      </fieldset>

      <FormField label="Adresse" errors={fieldErrors.address}>
        {(control) => <input {...control} className={INPUT_CLASS} value={address} maxLength={255} onChange={(e) => setAddress(e.target.value)} />}
      </FormField>

      <div className="grid grid-cols-2 gap-2">
        <FormField label="Statut des données" errors={fieldErrors.data_status}>
          {(control) => (
            <select {...control} className={INPUT_CLASS} value={dataStatus} onChange={(e) => setDataStatus(e.target.value as DataStatus)}>
              {Object.entries(DATA_STATUSES).filter(([value]) => value !== "official" || canCertify).map(([value, { label }]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField label="Source" required={dataStatus === "official"} errors={fieldErrors.source}>
          {(control) => <input {...control} className={INPUT_CLASS} value={source} maxLength={255} onChange={(e) => setSource(e.target.value)} />}
        </FormField>
      </div>

      <FormField label="Description" errors={fieldErrors.description}>
        {(control) => <textarea {...control} className={INPUT_CLASS} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />}
      </FormField>

      {formError && (
        <p role="alert" className="text-xs text-danger">
          {formError}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button onClick={closeFacilityForm} disabled={submitting}>
          Annuler
        </Button>
        <Button type="submit" variant="primary" icon={Save} disabled={submitting}>
          {submitting ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
