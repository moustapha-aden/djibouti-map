import { KeyRound, Save } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { LOGIN_PATH, useAuth } from "@/hooks/useAuth";
import { HttpError, toError } from "@/lib/http";
import * as authService from "@/services/authService";
import type { AuthUser, UserPermissions } from "@/types/auth";

const PERMISSION_LABELS: Record<keyof UserPermissions, string> = {
  manage_geography: "Créer, modifier, importer et supprimer des données géographiques",
  certify_data: "Attribuer le statut « officielle » (ou « validée ») et modifier ces données",
  collect_addresses: "Relever des adresses sur le terrain (propositions)",
  validate_addresses: "Valider ou rejeter les adresses proposées",
  manage_users: "Gérer les utilisateurs et leurs rôles",
  view_audit_logs: "Consulter le journal d'activité",
  contest_participate: "Concours : participer (équipe, commune, photos)",
  contest_refer: "Concours : suivre les élèves de son établissement et valider les autorisations parentales",
  contest_moderate: "Concours : modérer les photos envoyées",
  contest_judge: "Concours : noter les photos validées",
  contest_map: "Concours : communes (places, ouverture) et zones exclues",
  contest_monitor: "Concours : consulter le tableau de bord",
  contest_administer: "Concours : classement, photothèque, équipes, référentiel et paramètres",
};

function useFormFeedback() {
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const fail = (error: unknown) => {
    if (error instanceof HttpError && Object.keys(error.fieldErrors).length > 0) setErrors(error.fieldErrors);
    else setMessage({ tone: "error", text: toError(error).message });
  };
  const reset = () => {
    setErrors({});
    setMessage(null);
  };
  return { errors, message, setMessage, fail, reset };
}

function Feedback({ message }: { message: { tone: "success" | "error"; text: string } | null }) {
  if (!message) return null;
  return (
    <p role={message.tone === "error" ? "alert" : "status"} className={`text-xs ${message.tone === "error" ? "text-danger" : "text-success"}`}>
      {message.text}
    </p>
  );
}

function ProfileForm({ user }: { user: AuthUser }) {
  const { setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? "");
  const [saving, setSaving] = useState(false);
  const feedback = useFormFeedback();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    feedback.reset();
    setSaving(true);
    try {
      setUser(await authService.updateProfile({ name, email }));
      feedback.setMessage({ tone: "success", text: "Profil enregistré." });
    } catch (error) {
      feedback.fail(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3" noValidate>
      <h3 className="text-sm font-semibold">Profil</h3>
      <FormField label="Nom" required errors={feedback.errors.name}>
        {(control) => <input {...control} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className={INPUT_CLASS} />}
      </FormField>
      <FormField label="Adresse e-mail" required errors={feedback.errors.email}>
        {(control) => (
          <input {...control} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className={INPUT_CLASS} />
        )}
      </FormField>
      <Feedback message={feedback.message} />
      <Button type="submit" variant="primary" icon={Save} disabled={saving}>
        {saving ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </form>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const feedback = useFormFeedback();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    feedback.reset();
    setSaving(true);
    try {
      await authService.updatePassword({ current_password: current, password, password_confirmation: confirmation });
      feedback.setMessage({ tone: "success", text: "Mot de passe modifié. Vos autres sessions ont été fermées." });
      setCurrent("");
      setPassword("");
      setConfirmation("");
    } catch (error) {
      feedback.fail(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3" noValidate>
      <h3 className="text-sm font-semibold">Mot de passe</h3>
      <FormField label="Mot de passe actuel" required errors={feedback.errors.current_password}>
        {(control) => (
          <input {...control} type="password" value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" className={INPUT_CLASS} />
        )}
      </FormField>
      <FormField label="Nouveau mot de passe" required errors={feedback.errors.password} hint="10 caractères minimum, avec des lettres et des chiffres.">
        {(control) => (
          <input {...control} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" className={INPUT_CLASS} />
        )}
      </FormField>
      <FormField label="Confirmer le nouveau mot de passe" required>
        {(control) => (
          <input
            {...control}
            type="password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="new-password"
            className={INPUT_CLASS}
          />
        )}
      </FormField>
      <Feedback message={feedback.message} />
      <Button type="submit" icon={KeyRound} disabled={saving}>
        {saving ? "Modification…" : "Changer le mot de passe"}
      </Button>
    </form>
  );
}

/** "Mon compte": role, permissions, profile and password. */
export function AccountPanel() {
  const { user } = useAuth();

  if (!user) {
    return (
      <p className="text-sm text-muted">
        <a href={LOGIN_PATH} className="text-accent hover:underline">
          Connectez-vous
        </a>{" "}
        pour gérer votre compte.
      </p>
    );
  }

  const granted = (Object.keys(PERMISSION_LABELS) as (keyof UserPermissions)[]).filter((permission) => user.permissions[permission]);

  return (
    <div className="space-y-6">
      <section className="space-y-2 rounded-lg border border-border p-3 text-xs">
        <p>
          Rôle : <strong className="text-accent">{user.role_label}</strong>
        </p>
        {granted.length > 0 ? (
          <ul className="list-disc space-y-0.5 pl-4 text-muted">
            {granted.map((permission) => (
              <li key={permission}>{PERMISSION_LABELS[permission]}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Consultation uniquement. Un administrateur peut modifier votre rôle.</p>
        )}
      </section>
      <ProfileForm key={user.id} user={user} />
      <PasswordForm />
    </div>
  );
}
