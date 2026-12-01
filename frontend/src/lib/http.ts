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

/** Fetches a JSON resource and throws an HttpError (with Laravel validation errors) on non-2xx responses. */
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });

  if (!response.ok) throw await errorFromResponse(response);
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
