"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";

import { APP_NAME } from "@/config/app";
import { cn } from "@/lib/cn";
import { readTheme, subscribeToTheme } from "@/lib/theme";

/** Horizontal logo: 622 × 200 px (pin + "Djib Map"). */
const HORIZONTAL_RATIO = 622 / 200;

interface AppLogoProps {
  /** "icon": the pin alone; "full": pin + "Djib Map". */
  variant?: "icon" | "full";
  /** Height in pixels. */
  height?: number;
  /** Fixed background whatever the theme: "light" = dark-blue "Djib", "dark" = white "Djib". */
  background?: "light" | "dark";
  className?: string;
}

/**
 * Platform logo, cut from public/images/image.png. Only one image is rendered: the full
 * version with a dark-blue "Djib" in light mode, a white "Djib" in dark mode.
 */
export function AppLogo({ variant = "icon", height = 40, background, className }: AppLogoProps) {
  const theme = useSyncExternalStore(subscribeToTheme, readTheme, () => "dark" as const);

  if (variant === "icon") {
    return (
      <Image
        src="/images/logo-icon.png"
        alt=""
        width={height}
        height={height}
        priority
        className={cn("shrink-0 object-contain", className)}
        style={{ height, width: height }}
      />
    );
  }

  const width = Math.round(height * HORIZONTAL_RATIO);
  const dark = (background ?? theme) === "dark";
  const src = dark ? "/images/logo-horizontal-dark.png" : "/images/logo-horizontal.png";
  return <Image src={src} alt={APP_NAME} width={width} height={height} priority className={cn("shrink-0", className)} style={{ height, width }} />;
}
