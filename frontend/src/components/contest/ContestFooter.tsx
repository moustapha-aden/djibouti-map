import Image from "next/image";

import { CONTEST_NAME, CONTEST_ORGANIZERS, CONTEST_TECHNICAL_PARTNER } from "@/config/contest";
import { allContestPhotos, FLAG } from "@/config/contestPhotos";

/** Footer of the public pages: flag, organisers and photo credits. */
export function ContestFooter() {
  const photos = allContestPhotos();
  const unsourced = photos.filter((photo) => photo.credit === null).length;

  return (
    <footer className="border-t border-heritage-sand bg-heritage-ink text-white/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Image src={FLAG.src} alt={FLAG.label} width={60} height={38} loading="lazy" className="h-auto w-[60px] rounded-sm bg-white" />
          <p>
            <span className="font-semibold text-white">{CONTEST_NAME}</span> · Organisé par {CONTEST_ORGANIZERS}
          </p>
        </div>
        <p>Soutien technique : {CONTEST_TECHNICAL_PARTNER}</p>
      </div>
      <details className="mx-auto max-w-6xl px-4 pb-6 text-xs text-white/60">
        <summary className="cursor-pointer hover:text-white">Crédits photos</summary>
        <ul className="mt-2 space-y-0.5">
          {photos.map((photo) => (
            <li key={photo.src}>
              {photo.label} : {photo.credit ?? "auteur et licence à préciser"}
            </li>
          ))}
        </ul>
        {unsourced > 0 && <p className="mt-2 text-amber-300">{unsourced} photo(s) restent à sourcer avant la mise en ligne.</p>}
      </details>
    </footer>
  );
}
