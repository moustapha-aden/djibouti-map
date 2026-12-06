import type { Metadata } from "next";

import { MySubmissions } from "@/components/contest/participant/MySubmissions";

export const metadata: Metadata = { title: "Mes envois" };

export default function ParticipantSubmissionsPage() {
  return <MySubmissions />;
}
