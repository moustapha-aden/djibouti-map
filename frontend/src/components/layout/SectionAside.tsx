import type { ReactNode } from "react";

import { useGeography } from "@/hooks/useGeography";
import { cn } from "@/lib/cn";

import { PANEL_CLASSES } from "./panelClasses";

interface SectionAsideProps {
  children: ReactNode;
  /** Mobile: bottom sheet leaving the map visible (field survey), instead of a full-screen panel. */
  sheet?: boolean;
  /** Wider column from the md breakpoint (photo review). */
  wide?: boolean;
  className?: string;
}

/**
 * Left section panel. On mobile it covers the map, except for map work (field survey, drawing):
 * it then becomes a bottom sheet, and it steps aside while a location is picked on the map.
 */
export function SectionAside({ children, sheet = false, wide = false, className }: SectionAsideProps) {
  const { isPickingLocation, isDrawing } = useGeography();
  const bottomSheet = sheet || isDrawing;

  return (
    <aside
      aria-label="Panneau de section"
      className={cn(
        wide ? PANEL_CLASSES.replace("md:w-80", "md:w-[28rem] xl:w-[34rem]") : PANEL_CLASSES,
        "md:inset-0 md:border-r",
        bottomSheet ? "inset-x-0 bottom-0 h-[55%] rounded-t-xl border-t md:h-auto md:rounded-none md:border-t-0" : "inset-0",
        isPickingLocation && "max-md:hidden",
        className,
      )}
    >
      {children}
    </aside>
  );
}
