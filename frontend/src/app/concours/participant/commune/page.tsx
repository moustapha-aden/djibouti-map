import type { Metadata } from "next";

import { CommuneReservation } from "@/components/contest/participant/CommuneReservation";

export const metadata: Metadata = { title: "Ma commune" };

export default function ParticipantCommunePage() {
  return <CommuneReservation />;
}
