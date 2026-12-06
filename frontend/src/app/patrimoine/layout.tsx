import type { Metadata, Viewport } from "next";

import { ContestProvider } from "@/components/contest/ContestProvider";
import { SimulatedSmsBanner } from "@/components/contest/SimulatedSmsBanner";
import { CONTEST_NAME, CONTEST_TAGLINE } from "@/config/contest";

export const metadata: Metadata = {
  title: { default: CONTEST_NAME, template: `%s · ${CONTEST_NAME}` },
  description: `${CONTEST_TAGLINE}. Photographiez le patrimoine de votre quartier et racontez son histoire.`,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

/**
 * Space of the contest « Ma ville, mon patrimoine »: its own look (flag colours, light
 * background), independent of the map site. The root layout locks the body scroll for the
 * map: this container scrolls instead.
 *
 * Route groups: (site) public pages with the site header, (forms) login and registration on the
 * full-screen photo, espace = participant space.
 */
export default function ContestLayout({ children }: LayoutProps<"/patrimoine">) {
  return (
    <ContestProvider>
      <div className="flex h-dvh flex-col overflow-y-auto bg-heritage-paper text-heritage-ink">
        <SimulatedSmsBanner />
        {children}
      </div>
    </ContestProvider>
  );
}
