"use client";

import { useEffect, useState } from "react";

import { fetchSubmissionImage } from "@/services/contestService";

/**
 * Object URL of a private contest photo (fetched with the session cookie) or of a local Blob,
 * revoked when the component goes away or the source changes.
 */
export function usePrivateImage(source: string | Blob | null): string | null {
  const [image, setImage] = useState<{ source: string | Blob; url: string } | null>(null);

  useEffect(() => {
    if (!source) return;
    let objectUrl: string | null = null;
    const controller = new AbortController();
    const blob = typeof source === "string" ? fetchSubmissionImage(source, controller.signal) : Promise.resolve(source);
    blob.then(
      (value) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(value);
        setImage({ source, url: objectUrl });
      },
      () => undefined,
    );
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source]);

  // Never show the previous photo while the next one loads.
  return image && image.source === source ? image.url : null;
}
