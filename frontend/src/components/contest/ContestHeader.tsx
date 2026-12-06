"use client";

import { Camera } from "lucide-react";
import Link from "next/link";

import { CONTEST_BASE_PATH, CONTEST_LOGIN_PATH, CONTEST_NAME } from "@/config/contest";
import { LOGIN_PATH } from "@/hooks/useAuth";

export function ContestHeader() {
  return (
    <header className="border-b border-heritage-sand bg-heritage-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href={CONTEST_BASE_PATH} className="flex items-center gap-2 font-semibold text-heritage-ink">
          <span className="flex size-9 items-center justify-center rounded-full bg-heritage-green text-white">
            <Camera className="size-5" aria-hidden />
          </span>
          <span className="leading-tight">
            {CONTEST_NAME}
            <span className="block text-xs font-normal text-heritage-ink/60">1977 – 2027</span>
          </span>
        </Link>
        <nav aria-label="Espace du concours" className="flex items-center gap-2 text-sm">
          <Link
            href={`${LOGIN_PATH}?next=${CONTEST_BASE_PATH}`}
            className="rounded-md px-3 py-1.5 text-heritage-ink/70 hover:bg-heritage-sand/60 hover:text-heritage-ink"
          >
            Espace organisation
          </Link>
          <Link href={CONTEST_LOGIN_PATH} className="rounded-md bg-heritage-green px-3 py-1.5 font-semibold text-white hover:bg-heritage-green-deep">
            Participer
          </Link>
        </nav>
      </div>
    </header>
  );
}
