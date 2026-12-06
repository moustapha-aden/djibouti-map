"use client";

import { Eye, EyeOff, KeyRound, LogOut } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { useAuth } from "@/hooks/useAuth";
import { HttpError, toError } from "@/lib/http";
import * as authService from "@/services/authService";

interface FirstPasswordStepProps {
  /** Password just typed on the login form (temporary one); asked again when unknown. */
  temporaryPassword: string | null;
  /** Input style of the login glass panel. */
  fieldClass: string;
  onDone: () => void;
}

/**
 * First login: the account still uses the password given by the administrator and must
 * choose its own before using the platform (also enforced by the API).
 */
export function FirstPasswordStep({ temporaryPassword, fieldClass, onDone }: FirstPasswordStepProps) {
  const { user, refresh, logout } = useAuth();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => firstFieldRef.current?.focus(), []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrors({});
    setMessage(null);
    if (password !== confirmation) {
      setErrors({ password_confirmation: ["Les deux mots de passe ne sont pas identiques."] });
      return;
    }
    setSaving(true);
    try {
      await authService.updatePassword({
        current_password: temporaryPassword ?? current,
        password,
        password_confirmation: confirmation,
      });
      await refresh();
      onDone();
    } catch (error) {
      if (error instanceof HttpError && Object.keys(error.fieldErrors).length > 0) {
        // The temporary password was kept from the login form: an error on it means it changed meanwhile.
        const { current_password: currentErrors, ...others } = error.fieldErrors;
        setErrors(others);
        if (currentErrors) setMessage(temporaryPassword ? "Le mot de passe provisoire n'est plus valable : reconnectez-vous." : currentErrors.join(" "));
      } else {
        setMessage(toError(error).message);
      }
    } finally {
      setSaving(false);
    }
  };

  const type = visible ? "text" : "password";
  const eye = (
    <button
      type="button"
      onClick={() => setVisible((value) => !value)}
      aria-label={visible ? "Masquer les mots de passe" : "Afficher les mots de passe"}
      aria-pressed={visible}
      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-white/60 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-300"
    >
      {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
    </button>
  );

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate aria-label="Choix du mot de passe">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Choisissez votre mot de passe</h2>
        <p className="text-sm text-white/60">
          {user ? `Bienvenue, ${user.name}. ` : ""}Première connexion : remplacez le mot de passe donné par l&apos;administrateur par
          un mot de passe personnel, connu de vous seul.
        </p>
      </div>

      {temporaryPassword === null && (
        <div className="[&_label]:text-white/70">
          <FormField label="Mot de passe provisoire" required errors={errors.current_password}>
            {(control) => (
              <input
                {...control}
                ref={firstFieldRef}
                type={type}
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                autoComplete="current-password"
                placeholder="Donné par l'administrateur"
                className={fieldClass}
              />
            )}
          </FormField>
        </div>
      )}
      <div className="[&_label]:text-white/70 [&_p]:text-white/50">
        <FormField label="Nouveau mot de passe" required errors={errors.password} hint="10 caractères minimum, avec des lettres et des chiffres.">
          {(control) => (
            <div className="relative">
              <input
                {...control}
                ref={temporaryPassword === null ? undefined : firstFieldRef}
                type={type}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                placeholder="Votre nouveau mot de passe"
                className={`${fieldClass} pr-11`}
              />
              {eye}
            </div>
          )}
        </FormField>
      </div>
      <div className="[&_label]:text-white/70">
        <FormField label="Confirmer le nouveau mot de passe" required errors={errors.password_confirmation}>
          {(control) => (
            <input
              {...control}
              type={type}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="new-password"
              placeholder="Retapez le nouveau mot de passe"
              className={fieldClass}
            />
          )}
        </FormField>
      </div>

      {message && (
        <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs text-red-200">
          {message}
        </p>
      )}
      <Button
        type="submit"
        variant="primary"
        icon={KeyRound}
        disabled={saving || !password || !confirmation || (temporaryPassword === null && !current)}
        className="w-full rounded-lg py-2.5 font-semibold shadow-lg shadow-black/40 [text-shadow:none]"
      >
        {saving ? "Enregistrement…" : "Enregistrer et continuer"}
      </Button>
      <button type="button" onClick={() => void logout()} className="flex w-full items-center justify-center gap-1.5 text-xs text-white/60 hover:text-white">
        <LogOut className="size-3.5" aria-hidden />
        Se déconnecter
      </button>
    </form>
  );
}
