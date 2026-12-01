import type { ReactNode } from "react";

import { useGeography } from "@/hooks/useGeography";
import { cn } from "@/lib/cn";

import { PANEL_CLASSES } from "./panelClasses";

/**
 * Left section panel. On mobile it covers the map, so it steps aside while a
 * form waits for a location to be picked on the map.
 */
export function SectionAside({ children }: { children: ReactNode }) {
  const { isPickingLocation } = useGeography();

  return (
    <aside aria-label="Panneau de section" className={cn(PANEL_CLASSES, "inset-0 md:border-r", isPickingLocation && "max-md:hidden")}>
      {children}
    </aside>
  );
}
