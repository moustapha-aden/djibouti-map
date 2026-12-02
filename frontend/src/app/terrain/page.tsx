import type { Metadata, Viewport } from "next";

import { FieldCapture } from "@/components/terrain/FieldCapture";
import { APP_NAME } from "@/config/app";

export const metadata: Metadata = {
  title: `Saisie terrain · ${APP_NAME}`,
  // Staff tool: not meant to be indexed by search engines.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function TerrainPage() {
  return <FieldCapture />;
}
