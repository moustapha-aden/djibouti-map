import type { Metadata } from "next";

import { SectorReservation } from "@/components/contest/participant/SectorReservation";

export const metadata: Metadata = { title: "Carte des secteurs" };

export default function ParticipantSectorsPage() {
  return <SectorReservation />;
}
