import type { Metadata } from "next";

import { PhotoCapture } from "@/components/contest/participant/PhotoCapture";

export const metadata: Metadata = { title: "Prendre une photo" };

export default function ParticipantPhotoPage() {
  return <PhotoCapture />;
}
