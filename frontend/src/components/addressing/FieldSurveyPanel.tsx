"use client";

import { CloudOff, LocateFixed, Wifi } from "lucide-react";
import { Marker } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { useGeography } from "@/hooks/useGeography";
import { useGps, useOnline, useSurveyDrafts, useSurveyStreets, type SurveyPoint } from "@/hooks/useFieldSurvey";
import { useMap } from "@/hooks/useMap";
import type { SurveyDraft } from "@/types/addressing";

import { SurveyDraftList } from "./SurveyDraftList";
import { SurveyForm, type MapPicking } from "./SurveyForm";

const SURVEY_ZOOM = 18;

function doorMarkerElement(): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("aria-label", "Porte en cours de relevé");
  element.className = "size-5 rounded-full border-[3px] border-white bg-accent shadow-lg ring-4 ring-accent/30";
  return element;
}

function draftMarkerElement(draft: SurveyDraft): HTMLElement {
  const element = document.createElement("div");
  const sent = draft.sync.state === "sent";
  element.className =
    "flex min-w-5 h-5 items-center justify-center rounded-full border-2 border-white px-1 text-[10px] font-bold leading-none text-white shadow " +
    (sent ? "bg-success" : draft.sync.state === "error" ? "bg-danger" : "bg-warning");
  element.textContent = draft.number || "?";
  element.title = `${draft.number || "Sans numéro"} · ${sent ? "envoyé" : "sur le téléphone"}`;
  return element;
}

/**
 * Field survey inside the map site: the agent sees the map and the imagery, places the door
 * (GPS or touch on the map), types the number and the street, and sends later. Phone surveys
 * are shown on the map with their numbers so that no door is surveyed twice.
 */
export function FieldSurveyPanel() {
  const { map } = useMap();
  const { pickLocation, cancelPickLocation, isPickingLocation } = useGeography();
  const online = useOnline();
  const gps = useGps();
  const { streets, from: streetsFrom } = useSurveyStreets(online);
  const survey = useSurveyDrafts();
  const [point, setPoint] = useState<SurveyPoint | null>(null);
  const centredOnce = useRef(false);

  const mapPicking = useMemo<MapPicking>(
    () => ({ start: (onPick) => pickLocation(({ longitude, latitude }) => onPick({ longitude, latitude })), cancel: cancelPickLocation, active: isPickingLocation }),
    [pickLocation, cancelPickLocation, isPickingLocation],
  );

  // Leaving the panel stops a pending "touch the map".
  useEffect(() => () => cancelPickLocation(), [cancelPickLocation]);

  // First GPS fix: bring the map to the agent, at house level.
  useEffect(() => {
    if (!map || !gps.fix || centredOnce.current) return;
    centredOnce.current = true;
    map.flyTo({ center: [gps.fix.longitude, gps.fix.latitude], zoom: Math.max(map.getZoom(), SURVEY_ZOOM) });
  }, [map, gps.fix]);

  // Door being surveyed.
  useEffect(() => {
    if (!map || !point) return;
    const marker = new Marker({ element: doorMarkerElement() }).setLngLat([point.longitude, point.latitude]).addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, point]);

  // Surveys of this phone, with their numbers.
  useEffect(() => {
    if (!map) return;
    const markers = survey.drafts.map((draft) =>
      new Marker({ element: draftMarkerElement(draft) }).setLngLat([draft.longitude, draft.latitude]).addTo(map),
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [map, survey.drafts]);

  const locate = useCallback(
    (longitude: number, latitude: number) => map?.flyTo({ center: [longitude, latitude], zoom: Math.max(map.getZoom(), SURVEY_ZOOM) }),
    [map],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={`flex items-center gap-1 font-medium ${online ? "text-success" : "text-warning"}`} role="status">
          {online ? <Wifi className="size-3.5" aria-hidden /> : <CloudOff className="size-3.5" aria-hidden />}
          {online ? "En ligne" : "Hors ligne : les relevés restent sur le téléphone"}
        </span>
        <Button icon={LocateFixed} variant="ghost" disabled={!gps.fix} onClick={() => gps.fix && locate(gps.fix.longitude, gps.fix.latitude)} className="px-2 py-1 text-xs">
          Ma position
        </Button>
      </div>

      <SurveyForm gps={gps} streets={streets} streetsFrom={streetsFrom} onSave={survey.save} mapPicking={mapPicking} onPointChange={setPoint} />

      <div className="border-t border-border pt-3">
        <SurveyDraftList
          drafts={survey.drafts}
          streets={streets}
          online={online}
          sending={survey.sending}
          storageError={survey.storageError}
          onSend={survey.sendAll}
          onRemove={survey.remove}
          onClearSent={survey.clearSent}
          returnPath="/"
          onLocate={(draft) => locate(draft.longitude, draft.latitude)}
        />
      </div>
    </div>
  );
}
