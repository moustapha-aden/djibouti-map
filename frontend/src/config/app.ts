export const APP_NAME = "Djibouti Map";

export const APP_TAGLINE = "Plateforme cartographique";

/** Company that designs and develops the platform (shown on the login page). */
export const DEVELOPER_NAME = "Hypercube";

/**
 * Administrator contact shown on /login for staff without an account or with a forgotten
 * password (no public registration). Set in frontend/.env.local; empty fields are hidden.
 */
export const ADMIN_CONTACT = {
  name: process.env.NEXT_PUBLIC_ADMIN_CONTACT_NAME?.trim() || "Administrateur de la plateforme",
  email: process.env.NEXT_PUBLIC_ADMIN_CONTACT_EMAIL?.trim() || null,
  phone: process.env.NEXT_PUBLIC_ADMIN_CONTACT_PHONE?.trim() || null,
};

/** Base URL of the Laravel REST API (without trailing slash). */
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api";

/**
 * Origin of the Laravel application (Sanctum CSRF cookie route). The frontend and the API
 * must share the same host name (e.g. both "localhost", not "localhost" and "127.0.0.1"),
 * otherwise the session cookie is not sent.
 */
export const API_ORIGIN = new URL(API_BASE_URL).origin;
