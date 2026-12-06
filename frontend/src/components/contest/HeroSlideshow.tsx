"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import { CONTEST_LOGIN_PATH, CONTEST_NAME, CONTEST_TAGLINE } from "@/config/contest";
import { HERO_SLIDES } from "@/config/contestPhotos";

const SLIDE_DURATION_MS = 7000;

/**
 * Full-screen hero of the public home page: the six slides cross-fade every 7 s with a slow
 * zoom out (CSS). Only the first two pictures load at first, the next one just before its turn.
 * With "reduce motion", the first picture stays.
 */
export function HeroSlideshow() {
  const [active, setActive] = useState(0);
  /** Highest slide index allowed to load. */
  const [loaded, setLoaded] = useState(1);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setActive((current) => {
        const next = (current + 1) % HERO_SLIDES.length;
        setLoaded((max) => Math.max(max, Math.min(next + 1, HERO_SLIDES.length - 1)));
        return next;
      });
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section aria-labelledby="hero-title" className="relative isolate h-screen overflow-hidden bg-heritage-ink supports-[height:100dvh]:h-dvh">
      {HERO_SLIDES.map((slide, index) =>
        index <= loaded ? (
          <div key={slide.src} className="heritage-slide absolute inset-0 -z-20" data-active={index === active} aria-hidden>
            <Image
              src={slide.src}
              alt=""
              fill
              sizes="100vw"
              loading={index === 0 ? "eager" : "lazy"}
              fetchPriority={index === 0 ? "high" : "auto"}
              className="object-cover"
            />
          </div>
        ) : null,
      )}
      {/* Dark gradient at the bottom keeps the title readable on every picture. */}
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-heritage-ink/95 via-heritage-ink/45 to-heritage-ink/10" aria-hidden />

      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-4 pb-[max(2.5rem,10vh)] text-white">
        <p className="text-sm font-medium uppercase tracking-widest text-heritage-sky">{CONTEST_TAGLINE}</p>
        <h1 id="hero-title" className="mt-3 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
          {CONTEST_NAME}
        </h1>
        <p className="mt-4 max-w-xl text-lg text-white/90">
          Du 27 juin 1977 au 27 juin 2027 : photographie le patrimoine de ton quartier, raconte l&apos;histoire de chaque lieu et
          transmets-la aux générations futures.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href={CONTEST_LOGIN_PATH}
            className="inline-flex w-full items-center justify-center rounded-md bg-heritage-green px-6 py-3 font-semibold text-white hover:bg-heritage-green-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
          >
            Je m&apos;inscris ou je me connecte
          </Link>
          <a
            href="#villes"
            className="inline-flex w-full items-center justify-center rounded-md border border-white/70 px-6 py-3 font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
          >
            Découvrir les villes
          </a>
        </div>
      </div>
    </section>
  );
}
