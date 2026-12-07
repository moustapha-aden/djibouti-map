import { API_ORIGIN } from "@/config/app";

export class HttpError extends Error {
  readonly status: number;
  /** Laravel validation errors (422), keyed by field. */
  readonly fieldErrors: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors: Record<string, string[]> = {}) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

async function errorFromResponse(response: Response): Promise<HttpError> {
  if (response.status === 429) {
    return new HttpError(429, "Trop de requêtes en peu de temps : patientez une minute puis réessayez.");
  }
  const fallback = `${response.status} ${response.statusText}`.trim();
  try {
    const body = (await response.json()) as { message?: unknown; errors?: unknown };
    const message = typeof body.message === "string" && body.message ? body.message : fallback;
    const errors = typeof body.errors === "object" && body.errors !== null ? (body.errors as Record<string, string[]>) : {};
    return new HttpError(response.status, message, errors);
  } catch {
    return new HttpError(response.status, fallback);
  }
}

/** Fired when the API answers 401: the session ended (logout elsewhere, expiry, deactivation). */
export const SESSION_LOST_EVENT = "djibouti-map:session-lost";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function readCookie(name: string): string | null {
  const match = document.cookie.split("; ").find((cookie) => cookie.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/** Sanctum sets the XSRF-TOKEN cookie (readable by JavaScript, unlike the HttpOnly session cookie). */
async function ensureCsrfCookie(force = false): Promise<string | null> {
  if (force || !readCookie("XSRF-TOKEN")) {
    await fetch(`${API_ORIGIN}/sanctum/csrf-cookie`, { credentials: "include", headers: { Accept: "application/json" } });
  }
  return readCookie("XSRF-TOKEN");
}

/** Only our own API receives the session cookie and the CSRF token (never third parties). */
function isApiUrl(url: string): boolean {
  return new URL(url, window.location.href).origin === API_ORIGIN;
}

async function send(url: string, init: RequestInit | undefined, refreshCsrf: boolean): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = new Headers({ Accept: "application/json" });
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));

  if (!isApiUrl(url)) {
    // Third-party resources (e.g. the OpenFreeMap style) answer "Access-Control-Allow-Origin: *",
    // which browsers refuse for credentialed requests.
    return fetch(url, { ...init, headers });
  }

  if (!SAFE_METHODS.has(method)) {
    const token = await ensureCsrfCookie(refreshCsrf);
    if (token) headers.set("X-XSRF-TOKEN", token);
  }

  // The session cookie (HttpOnly) is sent with every API call; reading stays public anyway.
  return fetch(url, { ...init, headers, credentials: "include" });
}

/**
 * Fetches a JSON resource and throws an HttpError (with Laravel validation errors) on non-2xx
 * responses. Writes carry the CSRF token; an expired token (419) is renewed and retried once.
 */
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response = await send(url, init, false);
  if (response.status === 419 && isApiUrl(url)) response = await send(url, init, true);

  if (!response.ok) {
    if (response.status === 401 && isApiUrl(url)) window.dispatchEvent(new Event(SESSION_LOST_EVENT));
    throw await errorFromResponse(response);
  }
  if (response.status === 204) return undefined as T;

  return (await response.json()) as T;
}

/** Sends a JSON body (POST, PUT, PATCH). */
export function sendJson<T>(url: string, method: "POST" | "PUT" | "PATCH", body: unknown): Promise<T> {
  return fetchJson<T>(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * Downloads a file from the API (CSV export…) with the session cookie and saves it under the
 * name given by Content-Disposition, or the fallback name.
 */
export async function downloadFile(url: string, fallbackName: string): Promise<void> {
  const response = await send(url, { headers: { Accept: "text/csv, application/json" } }, false);
  if (!response.ok) {
    if (response.status === 401 && isApiUrl(url)) window.dispatchEvent(new Event(SESSION_LOST_EVENT));
    throw await errorFromResponse(response);
  }
  const name = /filename="?([^";]+)"?/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
