import { Landmark, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { HeroSlideshow } from "@/components/contest/HeroSlideshow";
import { CONTEST_CATEGORIES, CONTEST_LOGIN_PATH, CONTEST_STEPS } from "@/config/contest";
import { CITY_PHOTOS, GALLERY } from "@/config/contestPhotos";
import { cn } from "@/lib/cn";

export default function ContestHomePage() {
  return (
    <>
      <HeroSlideshow />

      <section aria-labelledby="steps-title" className="mx-auto max-w-6xl px-4 py-16">
        <h2 id="steps-title" className="text-2xl font-bold">
          Comment participer
        </h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {CONTEST_STEPS.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-heritage-sand bg-white p-5 shadow-sm">
              <span className="flex size-8 items-center justify-center rounded-full bg-heritage-sky-deep text-sm font-bold text-white">{index + 1}</span>
              <h3 className="mt-3 font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-heritage-ink/70">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="villes" aria-labelledby="cities-title" className="scroll-mt-4 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 id="cities-title" className="text-2xl font-bold">
            Six villes, six histoires
          </h2>
          <p className="mt-2 text-heritage-ink/70">Chaque ville est découpée en secteurs à photographier.</p>
          <ul className="mt-8 grid auto-rows-[11rem] grid-cols-2 gap-4 sm:auto-rows-[13rem] md:grid-cols-4">
            {CITY_PHOTOS.map((photo, index) => (
              <li
                key={photo.city}
                className={cn("group relative overflow-hidden rounded-xl bg-heritage-sand", index === 0 && "col-span-2 row-span-2")}
              >
                <Image
                  src={photo.src}
                  alt={photo.label}
                  fill
                  loading="lazy"
                  sizes={index === 0 ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 50vw"}
                  className="object-cover transition-transform duration-700 motion-safe:group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-heritage-ink/85 via-heritage-ink/20 to-transparent" aria-hidden />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <p className={cn("font-semibold", index === 0 ? "text-2xl" : "text-lg")}>{photo.name}</p>
                  <p className="text-sm text-white/80">{photo.caption}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="categories-title" className="mx-auto max-w-6xl px-4 py-16">
        <h2 id="categories-title" className="text-2xl font-bold">
          Ce que tu peux photographier
        </h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CONTEST_CATEGORIES.map((category) => (
            <li key={category.id} className="flex gap-3 rounded-xl border border-heritage-sand bg-white p-5">
              <Landmark className="mt-0.5 size-5 shrink-0 text-heritage-red" aria-hidden />
              <div>
                <h3 className="font-semibold">{category.label}</h3>
                <p className="mt-1 text-sm text-heritage-ink/70">{category.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="gallery-title" className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 id="gallery-title" className="text-2xl font-bold">
            Djibouti en images
          </h2>
          {/* Small files: shown at their real size, never stretched. */}
          <ul className="mt-8 flex flex-wrap justify-center gap-4">
            {GALLERY.map((photo) => (
              <li key={photo.src} className="overflow-hidden rounded-lg shadow-sm">
                <Image src={photo.src} alt={photo.label} width={photo.width} height={photo.height} loading="lazy" className="block h-auto max-w-full" />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="final-title" className="heritage-final-band relative overflow-hidden text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-20">
          <span className="hidden size-20 shrink-0 items-center justify-center rounded-full bg-heritage-green sm:flex" aria-hidden>
            <Star className="size-10 fill-heritage-red text-heritage-red" />
          </span>
          <div className="max-w-xl">
            <h2 id="final-title" className="text-3xl font-bold">
              Prêt à mettre ton quartier à l&apos;honneur ?
            </h2>
            <p className="mt-3 text-white/90">Inscris-toi avec ton numéro de téléphone : un code par SMS suffit, sans mot de passe.</p>
            <Link
              href={CONTEST_LOGIN_PATH}
              className="mt-6 inline-flex w-full items-center justify-center rounded-md bg-white px-6 py-3 font-semibold text-heritage-sky-deep hover:bg-heritage-paper sm:w-auto"
            >
              Je m&apos;inscris ou je me connecte
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
