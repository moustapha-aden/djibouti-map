"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

import { applyTheme, readTheme, subscribeToTheme } from "@/lib/theme";

import { IconButton } from "./IconButton";

/** Switches between the light ("mode clair") and dark ("mode sombre") themes. */
export function ThemeToggle() {
  // Server render: dark (default); the real theme is read on the client.
  const theme = useSyncExternalStore(subscribeToTheme, readTheme, () => "dark" as const);
  const next = theme === "dark" ? "light" : "dark";

  return (
    <IconButton
      label={next === "light" ? "Passer en mode clair" : "Passer en mode sombre"}
      icon={theme === "dark" ? Sun : Moon}
      onClick={() => applyTheme(next)}
    />
  );
}
