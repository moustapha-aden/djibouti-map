"use client";

import Link from "next/link";

import { AppLogo } from "@/components/ui/AppLogo";
import { CONTEST_BASE_PATH, CONTEST_LOGIN_PATH, CONTEST_NAME } from "@/config/contest";

export function ContestHeader() {
  return (
    <header className="border-b border-heritage-sand bg-heritage-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href={CONTEST_BASE_PATH} className="flex items-center gap-2 font-semibold text-heritage-ink">
          <AppLogo variant="icon" height={40} />
          <span className="leading-tight">
            {CONTEST_NAME}
            <span className="block text-xs font-normal text-heritage-ink/60">1977 – 2027</span>
          </span>
        </Link>
        <nav aria-label="Espace du concours" className="flex items-center gap-2 text-sm">
          <Link href={CONTEST_LOGIN_PATH} className="rounded-md bg-heritage-green px-3 py-1.5 font-semibold text-white hover:bg-heritage-green-deep">
            Participer
          </Link>
        </nav>
      </div>
    </header>
  );
}
