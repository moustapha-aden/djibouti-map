import { HttpError } from "@/lib/http";
import { listQueue, markFailed, readPayload, removeEntry } from "@/lib/offline/contestQueue";
import { sendSubmission } from "@/services/contestService";

export interface SyncResult {
  sent: number;
  failed: number;
  remaining: number;
}

let running: Promise<SyncResult> | null = null;

/** A 4xx answer means the server will never accept this photo as it is: keep it aside. */
function isFinalRefusal(error: unknown): error is HttpError {
  return error instanceof HttpError && error.status >= 400 && error.status < 500 && ![401, 408, 419, 429].includes(error.status);
}

function messageOf(error: HttpError): string {
  return Object.values(error.fieldErrors)[0]?.[0] ?? error.message;
}

/**
 * Sends the participant's pending photos, oldest first, one at a time. Stops at the first
 * network error, server error or lost session (the photos stay in line for the next try).
 * A photo the server refuses (outside the commune…) is accepted, then listed with its reason.
 * Only one sync runs at a time; a second call gets the running one.
 */
export function syncPendingSubmissions(userId: number): Promise<SyncResult> {
  running ??= (async () => {
    const result: SyncResult = { sent: 0, failed: 0, remaining: 0 };
    try {
      const entries = (await listQueue(userId)).filter((entry) => entry.status === "pending");
      for (const [index, entry] of entries.entries()) {
        try {
          const payload = await readPayload(entry);
          await sendSubmission(entry.client_uuid, payload.fields, payload.position, payload.photo);
          await removeEntry(entry.client_uuid);
          result.sent++;
        } catch (error) {
          if (isFinalRefusal(error)) {
            await markFailed(entry, messageOf(error));
            result.failed++;
            continue;
          }
          result.remaining = entries.length - index;
          break;
        }
      }
      return result;
    } finally {
      running = null;
    }
  })();
  return running;
}
