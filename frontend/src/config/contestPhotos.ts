/**
 * Every picture of the contest space « Ma ville, mon patrimoine », in one place.
 * No screen writes an image path itself (single exception: the final band of the home page,
 * whose background is declared in globals.css). To change a picture, change it here.
 *
 * Files are in public/img and served as they are (/img/...). Large backgrounds are WebP.
 *
 * Credits: the authors and licences of these pictures are not recorded yet. Every external
 * picture must have its author and licence filled in (`credit`) before going online; they
 * are listed in « Crédits photos » at the bottom of the public home page.
 */

import type { ContestCityId } from "@/types/contest";

export interface ContestPhoto {
  src: string;
  width: number;
  height: number;
  /** What the picture shows: alt text of informative pictures, label of decorative ones. */
  label: string;
  /** "Author, licence" — null until sourced. */
  credit: string | null;
}

/** Full-screen slideshow of the public home page (1672 × 941). */
export const HERO_SLIDES: readonly ContestPhoto[] = [
  { src: "/img/slides/nuit.webp", width: 1672, height: 941, label: "Djibouti-ville la nuit", credit: null },
  { src: "/img/slides/monument.webp", width: 1672, height: 941, label: "Le monument de l'Indépendance", credit: null },
  { src: "/img/slides/coucheSoleil.webp", width: 1672, height: 941, label: "Coucher de soleil sur la mer", credit: null },
  { src: "/img/slides/montagnes.webp", width: 1672, height: 941, label: "Les montagnes", credit: null },
  { src: "/img/slides/assal.webp", width: 1672, height: 941, label: "Le lac Assal", credit: null },
  { src: "/img/slides/front.webp", width: 1672, height: 941, label: "Un boutre devant le front de mer", credit: null },
];

/** Background of the login and of every participant form (fixed, no animation, no blur). */
export const LOGIN_BG: ContestPhoto = {
  src: "/img/independance-50.webp",
  width: 1672,
  height: 940,
  label: "Le monument de l'Indépendance décoré pour le cinquantenaire",
  credit: null,
};

export interface CityPhoto extends ContestPhoto {
  city: ContestCityId;
  name: string;
  /** Short caption under the city name. */
  caption: string;
}

/** One picture per contest city. Captions only state what is certain (no invented place). */
export const CITY_PHOTOS: readonly CityPhoto[] = [
  { city: "djibouti", name: "Djibouti-ville", caption: "La capitale", src: "/img/bjibouti.jpeg", width: 515, height: 388, label: "Djibouti-ville", credit: null },
  { city: "ali-sabieh", name: "Ali Sabieh", caption: "Chef-lieu de la région d'Ali Sabieh", src: "/img/als.webp", width: 1200, height: 900, label: "Ali Sabieh", credit: null },
  { city: "arta", name: "Arta", caption: "Chef-lieu de la région d'Arta", src: "/img/art.webp", width: 1200, height: 773, label: "Arta", credit: null },
  { city: "dikhil", name: "Dikhil", caption: "Chef-lieu de la région de Dikhil", src: "/img/dik.webp", width: 1137, height: 830, label: "Dikhil", credit: null },
  { city: "obock", name: "Obock", caption: "Chef-lieu de la région d'Obock", src: "/img/obo.webp", width: 1200, height: 736, label: "Obock", credit: null },
  { city: "tadjourah", name: "Tadjourah", caption: "Chef-lieu de la région de Tadjourah", src: "/img/tad.webp", width: 1200, height: 900, label: "Tadjourah", credit: null },
];

/** « Djibouti en images »: small files, shown at their real size. */
export const GALLERY: readonly ContestPhoto[] = [
  { src: "/img/image3.jpg", width: 360, height: 240, label: "Bateaux amarrés dans le port", credit: null },
  { src: "/img/image4.jpg", width: 360, height: 240, label: "Le terminal à conteneurs et ses portiques", credit: null },
  { src: "/img/Image2.jpg", width: 359, height: 240, label: "Des dromadaires sur la plage", credit: null },
  { src: "/img/Carte_sur%20_djibouti.jpg", width: 360, height: 240, label: "Carte de la Corne de l'Afrique, Djibouti sous la loupe", credit: null },
];

/** Flag of Djibouti, in the footer. */
export const FLAG: ContestPhoto = { src: "/img/image5.jpg", width: 376, height: 240, label: "Drapeau de Djibouti", credit: null };

/** Front of the sea by day: brighter than the night view for a participant of Djibouti-ville. */
const DJIBOUTI_BANNER: ContestPhoto = HERO_SLIDES[5];

/** Picture of the participant's city, for the banners of the participant space. */
export function cityBanner(cityName: string | null | undefined): ContestPhoto {
  if (!cityName || cityName === "Djibouti-ville") return DJIBOUTI_BANNER;
  return CITY_PHOTOS.find((photo) => photo.name === cityName) ?? DJIBOUTI_BANNER;
}

/** Every picture with its credit, for « Crédits photos ». */
export function allContestPhotos(): ContestPhoto[] {
  return [...HERO_SLIDES, LOGIN_BG, ...CITY_PHOTOS, ...GALLERY, FLAG];
}
