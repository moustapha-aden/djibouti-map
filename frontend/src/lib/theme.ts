/** Colour theme of the interface ("mode clair" / "mode sombre"), remembered on the device. */
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "dm-theme";

const THEME_EVENT = "dm-theme-change";

/**
 * Inline script run before the first paint (see app/layout.tsx): applies the saved theme,
 * or the system preference, so the page never flashes the wrong colours.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="dark"}})();`;

export function readTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private browsing / blocked storage: the theme still applies for this visit.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function subscribeToTheme(onChange: () => void): () => void {
  window.addEventListener(THEME_EVENT, onChange);
  return () => window.removeEventListener(THEME_EVENT, onChange);
}
