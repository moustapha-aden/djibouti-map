import { HttpError, toError } from "@/lib/http";

/** Field errors of a Laravel 422 response, or a general message. */
export function splitErrors(failure: unknown): { fields: Record<string, string[]>; message: string | null } {
  if (failure instanceof HttpError && Object.keys(failure.fieldErrors).length > 0) {
    return { fields: failure.fieldErrors, message: null };
  }
  return { fields: {}, message: toError(failure).message };
}

/** Surface for people: m² under one hectare, hectares under 1 km², then km². */
export function formatArea(squareMetres: number | null | undefined): string {
  if (squareMetres === null || squareMetres === undefined) return "surface inconnue";
  if (squareMetres < 10_000) return `${Math.round(squareMetres).toLocaleString("fr-FR")} m²`;
  if (squareMetres < 1_000_000) return `${(squareMetres / 10_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ha`;
  return `${(squareMetres / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} km²`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}
