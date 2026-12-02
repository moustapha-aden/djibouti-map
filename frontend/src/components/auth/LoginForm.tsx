"use client";

import { Eye, EyeOff, LogIn, Mail, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FirstPasswordStep } from "./FirstPasswordStep";
import { FormField } from "@/components/ui/FormField";
import { AppLogo } from "@/components/ui/AppLogo";
import { ADMIN_CONTACT, DEVELOPER_NAME } from "@/config/app";
import { useAuth } from "@/hooks/useAuth";
import { HttpError, toError } from "@/lib/http";

import loginBackground from "../../../public/images/login-djibouti.jpg";

/** Inputs readable on the dark glass panel. */
const FIELD_CLASS =
  "w-full rounded-lg border border-white/15 bg-white/10 px-3 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-sky-300/70 focus:bg-white/15 focus:outline-none aria-invalid:border-red-400";

/** Only same-site paths are accepted after login (no open redirect). */
function safeNextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

/**
 * Staff login (/login): satellite view of Djibouti in the background, sign-in panel,
 * administrator contact (accounts are created by an administrator only).
 */
export function LoginForm() {
  const router = useRouter();
  const { status, user, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  /** Temporary password just typed, reused by the first-login step (memory only). */
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);

  useEffect(() => emailRef.current?.focus(), []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    setMessage(null);
    try {
      const signedIn = await login({ email, password, remember });
      if (signedIn.must_change_password) {
        setTemporaryPassword(password);
        setPassword("");
        return;
      }
      router.replace(safeNextPath());
    } catch (error) {
      if (error instanceof HttpError && Object.keys(error.fieldErrors).length > 0) setErrors(error.fieldErrors);
      else setMessage(toError(error).message);
      setPassword("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-dvh overflow-y-auto bg-[#06101c] text-white">
      {/* Real Sentinel-2 view of Djibouti-ville and the Gulf of Tadjourah (decorative). */}
      <Image src={loginBackground} alt="" fill priority placeholder="blur" sizes="100vw" className="object-cover object-[62%_58%]" />
      <div className="absolute inset-0 bg-[#06101c]/55" aria-hidden />
      <div className="absolute inset-0 bg-gradient-to-t from-[#06101c]/90 via-transparent to-transparent" aria-hidden />

      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-6 sm:px-8">
        <header className="flex items-center gap-3">
          <Link
            href="/"
            title="Retour à la carte"
            className="rounded-xl bg-white/95 px-3 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.45)] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-sky-300"
          >
            <AppLogo variant="full" height={44} background="light" />
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center py-10">
          <section className="mx-auto w-full max-w-md space-y-4">
            <div className="rounded-2xl border border-white/15 bg-transparent p-6 shadow-[0_20px_60px_rgba(0,0,0,0.6)] [text-shadow:0_1px_3px_rgba(0,0,0,0.7)] sm:p-8">
              {status === "ready" && user?.must_change_password ? (
                <FirstPasswordStep
                  temporaryPassword={temporaryPassword}
                  fieldClass={FIELD_CLASS}
                  onDone={() => {
                    setTemporaryPassword(null);
                    router.replace(safeNextPath());
                  }}
                />
              ) : status === "ready" && user ? (
                <div className="space-y-4 text-sm">
                  <h2 className="text-xl font-semibold">Bienvenue, {user.name}</h2>
                  <p className="text-white/70">Vous êtes connecté ({user.role_label}).</p>
                  <div className="flex flex-wrap gap-2">
                    <Link href="/" className="rounded-lg bg-sky-400 px-4 py-2 text-sm font-semibold text-[#06101c] hover:bg-sky-300">
                      Ouvrir la carte
                    </Link>
                    {user.permissions.collect_addresses && (
                      <Link href="/terrain" className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
                        Saisie terrain
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
                  <div className="space-y-1">
                    <h2 className="text-2xl font-semibold tracking-tight">Connexion</h2>
                    <p className="text-sm text-white/60">Identifiez-vous avec votre compte professionnel.</p>
                  </div>
                  <div className="[&_label]:text-white/70">
                    <FormField label="Adresse e-mail" required errors={errors.email}>
                      {(control) => (
                        <input
                          {...control}
                          ref={emailRef}
                          type="email"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          autoComplete="username"
                          placeholder="prenom.nom@exemple.dj"
                          className={FIELD_CLASS}
                        />
                      )}
                    </FormField>
                  </div>
                  <div className="[&_label]:text-white/70">
                    <FormField label="Mot de passe" required errors={errors.password}>
                      {(control) => (
                        <div className="relative">
                          <input
                            {...control}
                            type={showPassword ? "text" : "password"}
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            autoComplete="current-password"
                            placeholder="Votre mot de passe"
                            className={`${FIELD_CLASS} pr-11`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((visible) => !visible)}
                            aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                            aria-pressed={showPassword}
                            title={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-white/60 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-300"
                          >
                            {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                          </button>
                        </div>
                      )}
                    </FormField>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-white/70">
                    <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="size-4 accent-sky-400" />
                    Rester connecté sur cet appareil
                  </label>
                  {message && (
                    <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs text-red-200">
                      {message}
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    icon={LogIn}
                    disabled={submitting || status === "loading"}
                    className="w-full rounded-lg py-2.5 font-semibold shadow-lg shadow-black/40 [text-shadow:none]"
                  >
                    {submitting ? "Connexion…" : "Se connecter"}
                  </Button>
                </form>
              )}
            </div>

            <div className="rounded-2xl border border-white/15 bg-transparent px-6 py-4 text-sm shadow-[0_20px_60px_rgba(0,0,0,0.6)] [text-shadow:0_1px_3px_rgba(0,0,0,0.7)]" aria-label="Contact de l'administrateur">
              <p className="text-xs font-medium uppercase tracking-wide text-white/50">Besoin d&apos;un accès ou mot de passe oublié ?</p>
              <p className="mt-1 font-medium">{ADMIN_CONTACT.name}</p>
              <div className="mt-2 flex flex-col gap-1.5 text-white/80">
                {ADMIN_CONTACT.email && (
                  <a href={`mailto:${ADMIN_CONTACT.email}`} className="flex items-center gap-2 hover:text-sky-300">
                    <Mail className="size-4 text-sky-300" aria-hidden />
                    {ADMIN_CONTACT.email}
                  </a>
                )}
                {ADMIN_CONTACT.phone && (
                  <a href={`tel:${ADMIN_CONTACT.phone.replace(/\s+/g, "")}`} className="flex items-center gap-2 hover:text-sky-300">
                    <Phone className="size-4 text-sky-300" aria-hidden />
                    {ADMIN_CONTACT.phone}
                  </a>
                )}
                {!ADMIN_CONTACT.email && !ADMIN_CONTACT.phone && <p className="text-white/60">Adressez-vous à votre administrateur.</p>}
              </div>
            </div>
          </section>
        </div>

        <footer className="flex flex-col gap-2 border-t border-white/10 pt-4 text-[11px] text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Conçu et développé par <span className="font-semibold tracking-[0.2em] text-white/90">{DEVELOPER_NAME.toUpperCase()}</span>
          </p>
          <p>
            Image : Copernicus Sentinel-2
            (CC BY 4.0) — contient des données Copernicus Sentinel modifiées
          </p>
        </footer>
      </div>
    </main>
  );
}
