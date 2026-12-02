"use client";

import { MapDrawingTool } from "@/components/map/MapDrawingTool";
import type { AreaGeometry } from "@/types/geography";

interface BoundaryDrawingToolProps {
  /** Geometry to edit (existing boundary, or a previous drawing). */
  initial: AreaGeometry | null;
  color: string;
  onDone: (geometry: AreaGeometry) => void;
  onCancel: () => void;
}

/** Hand drawing of an area boundary (one Polygon, or a MultiPolygon for several pieces). */
export function BoundaryDrawingTool(props: BoundaryDrawingToolProps) {
  return <MapDrawingTool kind="polygon" {...props} />;
}
