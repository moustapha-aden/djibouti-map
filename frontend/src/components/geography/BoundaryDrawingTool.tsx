"use client";

import { Check, Hexagon, MousePointer2, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
  type GeoJSONStoreFeatures,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";

import { Button } from "@/components/ui/Button";
import { useGeography } from "@/hooks/useGeography";
import { useMap } from "@/hooks/useMap";
import type { AreaGeometry, Position } from "@/types/geography";

type Tool = "polygon" | "select";

interface BoundaryDrawingToolProps {
  /** Geometry to edit (existing boundary, or a previous drawing). */
  initial: AreaGeometry | null;
  color: string;
  onDone: (geometry: AreaGeometry) => void;
  onCancel: () => void;
}

const POLYGON_STYLE = { fillColor: "#f59e0b", outlineColor: "#f59e0b", fillOpacity: 0.25, outlineWidth: 2.5 } as const;

/** Polygons of the drawing, as one Polygon or a MultiPolygon (several pieces, e.g. islands). */
function toGeometry(features: GeoJSONStoreFeatures[]): AreaGeometry | null {
  const rings = features
    .filter((feature) => feature.geometry.type === "Polygon")
    .map((feature) => feature.geometry.coordinates as Position[][]);
  if (rings.length === 0) return null;
  return rings.length === 1 ? { type: "Polygon", coordinates: rings[0] } : { type: "MultiPolygon", coordinates: rings };
}

function toFeatures(geometry: AreaGeometry): GeoJSONStoreFeatures[] {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.map((coordinates) => ({
    type: "Feature",
    properties: { mode: "polygon" },
    geometry: { type: "Polygon", coordinates },
  })) as GeoJSONStoreFeatures[];
}

/**
 * Hand drawing of a boundary on the map (terra-draw): click the vertices, double-click or click
 * the first point to close; then move, add (mid-points) or delete (right-click) vertices.
 * The result is validated again by the API (PostGIS topology, Djibouti envelope).
 */
export function BoundaryDrawingTool({ initial, color, onDone, onCancel }: BoundaryDrawingToolProps) {
  const { map } = useMap();
  const { setDrawing } = useGeography();
  const drawRef = useRef<TerraDraw | null>(null);
  const [tool, setTool] = useState<Tool>(initial ? "select" : "polygon");
  const [pieces, setPieces] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!map) return;
    setDrawing(true);
    const style = { ...POLYGON_STYLE, fillColor: color as `#${string}`, outlineColor: color as `#${string}` };
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawPolygonMode({
          styles: style,
          validation: (feature) => ValidateNotSelfIntersecting(feature),
        }),
        new TerraDrawSelectMode({
          flags: {
            polygon: {
              feature: {
                draggable: false,
                coordinates: { midpoints: true, draggable: true, deletable: true },
                validation: (feature) => ValidateNotSelfIntersecting(feature),
              },
            },
          },
        }),
      ],
    });
    draw.start();
    const count = () => setPieces(draw.getSnapshot().filter((feature) => feature.geometry.type === "Polygon").length);
    draw.on("change", count);
    draw.on("finish", () => {
      count();
      // Once a piece is closed, switch to editing: vertices can be moved right away.
      draw.setMode("select");
      setTool("select");
    });
    if (initial) {
      draw.addFeatures(toFeatures(initial));
      draw.setMode("select");
    } else {
      draw.setMode("polygon");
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
    drawRef.current?.setMode(next);
    setTool(next);
  };

  const clear = () => {
    drawRef.current?.clear();
    switchTool("polygon");
    setPieces(0);
  };

  const finish = () => {
    const geometry = toGeometry(drawRef.current?.getSnapshot() ?? []);
    if (!geometry) {
      setError("Tracez au moins un contour fermé (cliquez sur le premier point ou double-cliquez pour fermer).");
      return;
    }
    onDone(geometry);
  };

  return (
    <div className="space-y-2 rounded-md border border-accent/50 bg-accent/5 p-2.5 text-xs" role="group" aria-label="Dessin du contour">
      <p className="leading-relaxed text-muted">
        {tool === "polygon"
          ? "Cliquez sur la carte pour placer les sommets. Fermez le contour en cliquant sur le premier point ou en double-cliquant."
          : "Glissez un sommet pour le déplacer, le point au milieu d'un côté pour en ajouter un, clic droit pour en supprimer."}
      </p>
      <p className="text-[11px] text-warning">Tracez d&apos;après votre connaissance du terrain et l&apos;image satellite, jamais en recopiant Google Maps.</p>
      <div className="flex flex-wrap gap-1.5">
        <Button icon={Hexagon} variant={tool === "polygon" ? "primary" : "secondary"} onClick={() => switchTool("polygon")} className="px-2 py-1 text-xs">
          {pieces > 0 ? "Ajouter un morceau" : "Tracer"}
        </Button>
        <Button icon={MousePointer2} variant={tool === "select" ? "primary" : "secondary"} disabled={pieces === 0} onClick={() => switchTool("select")} className="px-2 py-1 text-xs">
          Modifier les points
        </Button>
        <Button icon={Trash2} variant="ghost" disabled={pieces === 0} onClick={clear} className="px-2 py-1 text-xs text-danger">
          Tout effacer
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-1.5 border-t border-border pt-2">
        <Button icon={X} onClick={onCancel} className="px-2 py-1 text-xs">
          Annuler le dessin
        </Button>
        <Button icon={Check} variant="primary" onClick={finish} className="px-2 py-1 text-xs">
          Utiliser ce contour ({pieces} morceau{pieces > 1 ? "x" : ""})
        </Button>
      </div>
    </div>
  );
}
