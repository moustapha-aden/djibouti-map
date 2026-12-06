"use client";

import { Check, Hexagon, MousePointer2, Spline, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  TerraDraw,
  TerraDrawLineStringMode,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
  type GeoJSONStoreFeatures,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";

import { Button } from "@/components/ui/Button";
import { useGeography } from "@/hooks/useGeography";
import { useMap } from "@/hooks/useMap";
import type { StreetGeometry } from "@/types/addressing";
import type { AreaGeometry, Position } from "@/types/geography";

/** What is drawn: an area boundary (polygons) or a street (lines). */
export type DrawingKind = "polygon" | "line";

type GeometryOf<K extends DrawingKind> = K extends "polygon" ? AreaGeometry : StreetGeometry;
type Tool = "draw" | "select";

interface MapDrawingToolProps<K extends DrawingKind> {
  kind: K;
  /** Geometry to edit (existing one, or a previous drawing). */
  initial: GeometryOf<K> | null;
  color: string;
  onDone: (geometry: GeometryOf<K>) => void;
  onCancel: () => void;
}

const TEXTS: Record<DrawingKind, { draw: string; edit: string; finish: string; empty: string; piece: [string, string]; group: string }> = {
  polygon: {
    draw: "Touchez / cliquez la carte pour placer les sommets. Fermez le contour en touchant le premier point (ou double-clic).",
    edit: "Glissez un sommet pour le déplacer, le point au milieu d'un côté pour en ajouter un, clic droit pour en supprimer.",
    finish: "Utiliser ce contour",
    empty: "Tracez au moins un contour fermé (touchez le premier point pour fermer).",
    piece: ["morceau", "morceaux"],
    group: "Dessin du contour",
  },
  line: {
    draw: "Touchez / cliquez la carte le long de la rue, d'un bout à l'autre. Touchez à nouveau le dernier point pour terminer le tronçon.",
    edit: "Glissez un point pour le déplacer, le point au milieu d'un segment pour en ajouter un, clic droit pour en supprimer.",
    finish: "Utiliser ce tracé",
    empty: "Tracez au moins un tronçon (touchez à nouveau le dernier point pour le terminer).",
    piece: ["tronçon", "tronçons"],
    group: "Dessin du tracé de la rue",
  },
};

const DRAW_MODE: Record<DrawingKind, string> = { polygon: "polygon", line: "linestring" };
const FEATURE_TYPE: Record<DrawingKind, "Polygon" | "LineString"> = { polygon: "Polygon", line: "LineString" };

/** Drawn features as one geometry: Polygon / MultiPolygon, or LineString / MultiLineString. */
function toGeometry<K extends DrawingKind>(kind: K, features: GeoJSONStoreFeatures[]): GeometryOf<K> | null {
  const parts = features.filter((feature) => feature.geometry.type === FEATURE_TYPE[kind]).map((feature) => feature.geometry.coordinates);
  if (parts.length === 0) return null;
  const geometry =
    kind === "polygon"
      ? parts.length === 1
        ? { type: "Polygon", coordinates: parts[0] as Position[][] }
        : { type: "MultiPolygon", coordinates: parts as Position[][][] }
      : parts.length === 1
        ? { type: "LineString", coordinates: parts[0] as Position[] }
        : { type: "MultiLineString", coordinates: parts as Position[][] };
  return geometry as GeometryOf<K>;
}

function toFeatures(kind: DrawingKind, geometry: AreaGeometry | StreetGeometry): GeoJSONStoreFeatures[] {
  const parts: unknown[] =
    geometry.type === "Polygon" || geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
  return parts.map((coordinates) => ({
    type: "Feature",
    properties: { mode: DRAW_MODE[kind] },
    geometry: { type: FEATURE_TYPE[kind], coordinates },
  })) as GeoJSONStoreFeatures[];
}

/**
 * Hand drawing on the map (terra-draw), with the mouse or the finger: area boundaries or street
 * lines, then vertex editing. The result is validated again by the API (PostGIS, Djibouti envelope).
 */
export function MapDrawingTool<K extends DrawingKind>({ kind, initial, color, onDone, onCancel }: MapDrawingToolProps<K>) {
  const { map } = useMap();
  const { setDrawing } = useGeography();
  const drawRef = useRef<TerraDraw | null>(null);
  const [tool, setTool] = useState<Tool>(initial ? "select" : "draw");
  const [pieces, setPieces] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const texts = TEXTS[kind];

  useEffect(() => {
    if (!map) return;
    setDrawing(true);
    const hex = color as `#${string}`;
    const drawMode =
      kind === "polygon"
        ? new TerraDrawPolygonMode({
            styles: { fillColor: hex, outlineColor: hex, fillOpacity: 0.25, outlineWidth: 2.5 },
            validation: (feature) => ValidateNotSelfIntersecting(feature),
          })
        : new TerraDrawLineStringMode({ styles: { lineStringColor: hex, lineStringWidth: 4, closingPointColor: hex } });
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        drawMode,
        new TerraDrawSelectMode({
          flags: {
            [DRAW_MODE[kind]]: {
              feature: {
                draggable: false,
                coordinates: { midpoints: true, draggable: true, deletable: true },
                ...(kind === "polygon" ? { validation: (feature: GeoJSONStoreFeatures) => ValidateNotSelfIntersecting(feature) } : {}),
              },
            },
          },
        }),
      ],
    });
    draw.start();
    const count = () => setPieces(draw.getSnapshot().filter((feature) => feature.geometry.type === FEATURE_TYPE[kind]).length);
    draw.on("change", count);
    draw.on("finish", () => {
      count();
      // Once a piece is finished, switch to editing: vertices can be moved right away.
      draw.setMode("select");
      setTool("select");
    });
    if (initial) {
      draw.addFeatures(toFeatures(kind, initial));
      draw.setMode("select");
    } else {
      draw.setMode(DRAW_MODE[kind]);
    }
    count();
    drawRef.current = draw;

    return () => {
      draw.stop();
      drawRef.current = null;
      setDrawing(false);
    };
    // The drawing session lives as long as the tool is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  const switchTool = (next: Tool) => {
    drawRef.current?.setMode(next === "draw" ? DRAW_MODE[kind] : "select");
    setTool(next);
  };

  const clear = () => {
    drawRef.current?.clear();
    switchTool("draw");
    setPieces(0);
  };

  const finish = () => {
    const geometry = toGeometry(kind, drawRef.current?.getSnapshot() ?? []);
    if (!geometry) {
      setError(texts.empty);
      return;
    }
    onDone(geometry);
  };

  return (
    <div className="space-y-2 rounded-md border border-accent/50 bg-accent/5 p-2.5 text-xs" role="group" aria-label={texts.group}>
      <p className="leading-relaxed text-muted">{tool === "draw" ? texts.draw : texts.edit}</p>
      <p className="text-[11px] text-warning">Tracez d&apos;après votre connaissance du terrain et l&apos;image satellite, jamais en recopiant Google Maps.</p>
      <div className="flex flex-wrap gap-1.5">
        <Button icon={kind === "polygon" ? Hexagon : Spline} variant={tool === "draw" ? "primary" : "secondary"} onClick={() => switchTool("draw")} className="px-2 py-1.5 text-xs">
          {pieces > 0 ? `Ajouter un ${texts.piece[0]}` : "Tracer"}
        </Button>
        <Button icon={MousePointer2} variant={tool === "select" ? "primary" : "secondary"} disabled={pieces === 0} onClick={() => switchTool("select")} className="px-2 py-1.5 text-xs">
          Modifier les points
        </Button>
        <Button icon={Trash2} variant="ghost" disabled={pieces === 0} onClick={clear} className="px-2 py-1.5 text-xs text-danger">
          Tout effacer
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-1.5 border-t border-border pt-2">
        <Button icon={X} onClick={onCancel} className="px-2 py-1.5 text-xs">
          Annuler le dessin
        </Button>
        <Button icon={Check} variant="primary" onClick={finish} className="px-2 py-1.5 text-xs">
          {texts.finish} ({pieces} {texts.piece[pieces > 1 ? 1 : 0]})
        </Button>
      </div>
    </div>
  );
}
