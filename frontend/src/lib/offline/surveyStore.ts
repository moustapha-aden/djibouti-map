import type { SurveyDraft } from "@/types/addressing";

/**
 * Field surveys kept on the phone (IndexedDB) until they are sent: they survive a page
 * reload, a closed browser and the absence of network. Photos are stored as Blobs.
 */
const DB_NAME = "djibouti-map-terrain";
const DB_VERSION = 1;
const DRAFTS = "drafts";
const CACHE = "cache";

/** Field agent profile kept on the phone for offline work: name and role only, never a token. */
export const OFFLINE_PROFILE_KEY = "agent-profile";

export interface OfflineProfile {
  name: string;
  role_label: string;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRAFTS)) db.createObjectStore(DRAFTS, { keyPath: "client_uuid" });
      if (!db.objectStoreNames.contains(CACHE)) db.createObjectStore(CACHE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Stockage local indisponible sur cet appareil."));
  });
}

async function run<T>(store: string, mode: IDBTransactionMode, operation: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      const request = operation(transaction.objectStore(store));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error("Erreur du stockage local."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Écriture locale annulée (espace insuffisant ?)."));
    });
  } finally {
    db.close();
  }
}

export async function listDrafts(): Promise<SurveyDraft[]> {
  const drafts = await run<SurveyDraft[]>(DRAFTS, "readonly", (store) => store.getAll());
  return drafts.sort((a, b) => b.surveyed_at.localeCompare(a.surveyed_at));
}

export function saveDraft(draft: SurveyDraft): Promise<IDBValidKey> {
  return run(DRAFTS, "readwrite", (store) => store.put(draft));
}

export function deleteDraft(clientUuid: string): Promise<undefined> {
  return run(DRAFTS, "readwrite", (store) => store.delete(clientUuid));
}

export function writeCache(key: string, value: unknown): Promise<IDBValidKey> {
  return run(CACHE, "readwrite", (store) => store.put(value, key));
}

export function readCache<T>(key: string): Promise<T | undefined> {
  return run<T | undefined>(CACHE, "readonly", (store) => store.get(key));
}

/**
 * RFC 4122 v4 identifier. crypto.randomUUID() only exists in secure contexts (HTTPS or
 * localhost); getRandomValues is available everywhere.
 */
export function newClientUuid(): string {
  if (typeof crypto.randomUUID === "function" && window.isSecureContext) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Resizes a photo to at most `maxSide` pixels and re-encodes it as JPEG: a few hundred KB
 * instead of several MB on a mobile connection. Re-encoding also drops the EXIF data
 * (including the phone's own GPS tag).
 */
export async function compressPhoto(file: File, maxSide = 1600, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Photo illisible."))), "image/jpeg", quality),
  );
}
