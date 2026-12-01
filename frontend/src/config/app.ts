export const APP_NAME = "Djibouti Map";

export const APP_TAGLINE = "Plateforme cartographique";

/** Base URL of the Laravel REST API (without trailing slash). */
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api";
