import type { Metadata } from "next";

import { ParticipantShell } from "@/components/contest/participant/ParticipantShell";

export const metadata: Metadata = { title: "Mon espace" };

export default function ParticipantSpaceLayout({ children }: LayoutProps<"/patrimoine/espace">) {
  return <ParticipantShell>{children}</ParticipantShell>;
}
