import Image from "next/image";
import type { ReactNode } from "react";

import { cityBanner } from "@/config/contestPhotos";

interface PageBannerProps {
  cityName: string;
  title: string;
  text: string;
  /** Number pills (e.g. open communes, places left). */
  pills?: ReactNode;
}

/** Photo band of the participant tabs other than the home: the city's picture, 190 px (160 px on mobile). */
export function PageBanner({ cityName, title, text, pills }: PageBannerProps) {
  const photo = cityBanner(cityName);

  return (
    <section className="relative isolate h-40 overflow-hidden bg-heritage-ink md:h-[190px]">
      <Image src={photo.src} alt="" aria-hidden fill sizes="100vw" loading="eager" className="-z-20 object-cover" />
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-heritage-ink/90 via-heritage-ink/60 to-heritage-ink/20" aria-hidden />
      <div className="mx-auto flex h-full max-w-6xl flex-col justify-end px-4 pb-5 text-white">
        <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/85">{text}</p>
        {pills && <div className="mt-2 flex flex-wrap gap-2 text-xs">{pills}</div>}
      </div>
    </section>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-white/20 px-2.5 py-1 font-semibold">{children}</span>;
}
