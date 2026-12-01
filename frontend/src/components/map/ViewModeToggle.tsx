import { TILTED_THRESHOLD } from "@/config/map";
import { useMapCamera } from "@/hooks/useMapCamera";
import { useMapNavigation, type ViewMode } from "@/hooks/useMapNavigation";
import { cn } from "@/lib/cn";

const MODES: readonly { mode: ViewMode; label: string; title: string }[] = [
  { mode: "2d", label: "2D", title: "Vue à plat (2D)" },
  { mode: "3d", label: "3D", title: "Vue 3D : inclinaison, relief et bâtiments" },
];

/** Switches between the flat 2D view and the tilted 3D view, with a smooth camera transition. */
export function ViewModeToggle() {
  const navigation = useMapNavigation();
  const camera = useMapCamera();
  const current: ViewMode = (camera?.pitch ?? 0) > TILTED_THRESHOLD ? "3d" : "2d";

  return (
    <div role="group" aria-label="Mode de vue" className="flex rounded-md border border-border bg-canvas p-0.5">
      {MODES.map(({ mode, label, title }) => {
        const active = mode === current;
        return (
          <button
            key={mode}
            type="button"
            title={title}
            aria-pressed={active}
            disabled={!navigation}
            onClick={() => navigation?.setViewMode(mode)}
            className={cn(
              "rounded px-2 py-1 text-xs font-medium transition-colors disabled:opacity-40",
              active ? "bg-accent/15 text-accent" : "text-muted enabled:hover:text-foreground",
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
