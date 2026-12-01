import { useCursorPosition } from "@/hooks/useCursorPosition";
import { useMapCamera } from "@/hooks/useMapCamera";
import { formatCoordinates } from "@/lib/format";

/** Zoom level and coordinates (pointer position, or map center on touch devices). */
export function MapStatusBar() {
  const camera = useMapCamera();
  const cursor = useCursorPosition();

  if (!camera) return null;

  const position = cursor ?? camera.center;

  return (
    <div
      aria-live="off"
      className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2 rounded-md border border-border bg-surface/90 px-2.5 py-1 font-mono text-[11px] text-muted shadow backdrop-blur"
    >
      <span>Z {camera.zoom.toFixed(1)}</span>
      <span className="h-3 w-px bg-border" aria-hidden />
      <span>{formatCoordinates(position.lng, position.lat)}</span>
    </div>
  );
}
