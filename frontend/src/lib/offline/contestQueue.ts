import type { ShotPosition, SubmissionFields } from "@/types/contest";

/**
 * Contest photos waiting to be sent, kept on the phone (IndexedDB) through a reload, a closed
 * browser or a lost network. Each photo and its record are encrypted with AES-GCM under a key
 * generated on the phone and stored as non-extractable: the script can use it, never read it.
 * On a non-secure page (plain HTTP outside localhost) WebCrypto does not exist: the entry is
 * then kept as is and flagged `encrypted: false`.
 */
const DB_NAME = "djibouti-map-patrimoine";
const DB_VERSION = 1;
const QUEUE = "queue";
const META = "meta";
const KEY_ID = "queue-key";

/** Fired on window whenever the queue changes (new photo, sent, failed). */
export const CONTEST_QUEUE_EVENT = "djibouti-map:contest-queue";

export interface QueuedPayload {
  fields: SubmissionFields;
  position: ShotPosition;
  commune_name: string | null;
  photo: Blob;
}

/** What can be listed without decrypting. */
export interface QueuedEntry {
  client_uuid: string;
  /** Owner account: another participant on the same phone never sends or sees it. */
  user_id: number;
  created_at: string;
  /** draft: kept by the participant, not sent yet; pending: to send as soon as possible; failed: refused. */
  status: "draft" | "pending" | "failed";
  error: string | null;
  encrypted: boolean;
  iv: Uint8Array<ArrayBuffer> | null;
  data: ArrayBuffer | QueuedPlain;
}

interface QueuedPlain {
  fields: SubmissionFields;
  position: ShotPosition;
  commune_name: string | null;
  photo: Blob;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(QUEUE)) db.createObjectStore(QUEUE, { keyPath: "client_uuid" });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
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

function notify(): void {
  window.dispatchEvent(new Event(CONTEST_QUEUE_EVENT));
}

function canEncrypt(): boolean {
  return typeof crypto !== "undefined" && typeof crypto.subtle !== "undefined" && window.isSecureContext;
}

/** The phone's key, created once; CryptoKey objects are stored as they are (structured clone). */
async function queueKey(): Promise<CryptoKey> {
  const existing = await run<CryptoKey | undefined>(META, "readonly", (store) => store.get(KEY_ID));
  if (existing) return existing;
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await run(META, "readwrite", (store) => store.put(key, KEY_ID));
  return key;
}

/** Length of the JSON record (4 bytes), the record, then the JPEG bytes. */
async function pack(payload: QueuedPayload): Promise<Uint8Array<ArrayBuffer>> {
  const header = new TextEncoder().encode(JSON.stringify({ fields: payload.fields, position: payload.position, commune_name: payload.commune_name }));
  const photo = new Uint8Array(await payload.photo.arrayBuffer());
  const bytes = new Uint8Array(4 + header.length + photo.length);
  new DataView(bytes.buffer).setUint32(0, header.length);
  bytes.set(header, 4);
  bytes.set(photo, 4 + header.length);
  return bytes;
}

function unpack(bytes: Uint8Array): QueuedPayload {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as Omit<QueuedPayload, "photo">;
  return { ...header, photo: new Blob([bytes.slice(4 + length)], { type: "image/jpeg" }) };
}

/** Keeps a new photo on the phone as a draft: it leaves only when the participant sends it. */
export async function enqueue(clientUuid: string, userId: number, payload: QueuedPayload): Promise<void> {
  const base = { client_uuid: clientUuid, user_id: userId, created_at: new Date().toISOString(), status: "draft" as const, error: null };
  let entry: QueuedEntry;
  if (canEncrypt()) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await queueKey(), await pack(payload));
    entry = { ...base, encrypted: true, iv, data };
  } else {
    entry = { ...base, encrypted: false, iv: null, data: payload };
  }
  await run(QUEUE, "readwrite", (store) => store.put(entry));
  notify();
}

export async function listQueue(userId: number): Promise<QueuedEntry[]> {
  const entries = await run<QueuedEntry[]>(QUEUE, "readonly", (store) => store.getAll());
  return entries.filter((entry) => entry.user_id === userId).sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function readPayload(entry: QueuedEntry): Promise<QueuedPayload> {
  if (!entry.encrypted) return entry.data as QueuedPlain;
  if (!canEncrypt() || !entry.iv) throw new Error("Cette photo chiffrée ne peut être lue que sur une page sécurisée (HTTPS).");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: entry.iv }, await queueKey(), entry.data as ArrayBuffer);
  return unpack(new Uint8Array(plain));
}

export async function removeEntry(clientUuid: string): Promise<void> {
  await run(QUEUE, "readwrite", (store) => store.delete(clientUuid));
  notify();
}

export async function markFailed(entry: QueuedEntry, error: string): Promise<void> {
  await run(QUEUE, "readwrite", (store) => store.put({ ...entry, status: "failed", error }));
  notify();
}

/** The participant sends a draft: it leaves now, or as soon as the network returns. */
export async function sendEntry(entry: QueuedEntry): Promise<void> {
  await run(QUEUE, "readwrite", (store) => store.put({ ...entry, status: "pending", error: null }));
  notify();
}

/** Puts a failed photo back in line (after the participant fixed what was wrong, e.g. consent). */
export async function retryEntry(entry: QueuedEntry): Promise<void> {
  await run(QUEUE, "readwrite", (store) => store.put({ ...entry, status: "pending", error: null }));
  notify();
}

/* Small cache of what the capture page needs offline (profile, territory). Cleared on logout. */

/** `{ user_id, profile }` of the last participant seen online on this phone. */
export const CONTEST_OFFLINE_PROFILE_KEY = "participant";

/** Territory (commune, neighbourhoods, excluded zones) of that participant. */
export const CONTEST_OFFLINE_TERRITORY_KEY = "territory";

export function writeContestCache(key: string, value: unknown): Promise<IDBValidKey> {
  return run(META, "readwrite", (store) => store.put(value, `cache:${key}`));
}

export function readContestCache<T>(key: string): Promise<T | undefined> {
  return run<T | undefined>(META, "readonly", (store) => store.get(`cache:${key}`));
}
