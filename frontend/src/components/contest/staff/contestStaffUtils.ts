import { HttpError, toError } from "@/lib/http";

/** First Laravel validation message, or the error message. */
export function messageOf(failure: unknown): string {
  if (failure instanceof HttpError) return Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

/** Score out of 30 written the French way (« 24,5 »). */
export function formatScore(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

export function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—";
}
