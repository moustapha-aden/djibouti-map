import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { AppLogo } from "@/components/ui/AppLogo";
import { CONTEST_BASE_PATH, CONTEST_NAME } from "@/config/contest";
import { LOGIN_BG } from "@/config/contestPhotos";
import { cn } from "@/lib/cn";

/** Shared classes of the fields on the photo: dark, half transparent. */
export const PHOTO_INPUT_CLASS =
  "w-full rounded-md border border-white/40 bg-black/45 px-3 py-2.5 text-white placeholder:text-white/50 focus:border-white focus:outline-none aria-invalid:border-red-300 disabled:opacity-60";

export const PHOTO_LABEL_CLASS = "block text-sm font-medium text-white heritage-text-shadow";

export const PHOTO_ERROR_CLASS = "text-sm font-medium text-red-200 heritage-text-shadow";

interface LoginLayoutProps {
  title: string;
  subtitle?: string;
  /** Registration uses a wider card (580 px instead of 420 px). */
  wide?: boolean;
  children: ReactNode;
}

/**
 * Login and participant forms: the 50th-anniversary monument fills the screen (fixed, no
 * animation), the site header is hidden and the logo moves into the card. Team choice: the
 * card is transparent (no background, no blur), only a thin white outline; text stays readable
 * thanks to a text shadow.
 */
export function LoginLayout({ title, subtitle, wide = false, children }: LoginLayoutProps) {
  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-10">
      <Image
        src={LOGIN_BG.src}
        alt=""
        aria-hidden
        fill
        sizes="100vw"
        loading="eager"
        fetchPriority="high"
        className="-z-20 object-cover object-[14%_40%] md:object-[30%_40%]"
      />
      <div className="absolute inset-0 -z-10 bg-heritage-ink/35" aria-hidden />
      {/* Two coloured halos floating slowly behind the card. */}
      <div className="heritage-halo absolute -left-16 top-1/4 -z-10 size-72 rounded-full bg-heritage-sky/35 blur-3xl" aria-hidden />
      <div className="heritage-halo absolute -right-10 bottom-1/5 -z-10 size-80 rounded-full bg-heritage-green/30 blur-3xl [animation-delay:-7s]" aria-hidden />

      <div className={cn("w-full rounded-2xl border border-white/70 p-6 text-white sm:p-8", wide ? "max-w-[580px]" : "max-w-[420px]")}>
        <Link href={CONTEST_BASE_PATH} className="flex items-center gap-2 font-semibold heritage-text-shadow">
          {/* White disc: the logo's dark-blue outline stays readable on the photo. */}
          <span className="flex size-11 items-center justify-center rounded-full bg-white shadow-md">
            <AppLogo variant="icon" height={34} />
          </span>
          {CONTEST_NAME}
        </Link>
        <h1 className="mt-6 text-2xl font-bold heritage-text-shadow">{title}</h1>
        {subtitle && <p className="mt-1 text-white/90 heritage-text-shadow">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
