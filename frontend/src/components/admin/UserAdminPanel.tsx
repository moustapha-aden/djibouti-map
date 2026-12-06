import { Search, UserPlus } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";

import { INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useGeographyData";
import { HttpError, toError } from "@/lib/http";
import { createUser, listUsers, updateUser } from "@/services/adminService";
import { listContestSchools } from "@/services/contestService";
import type { AuthUser, UserRole } from "@/types/auth";

export const ROLE_OPTIONS: readonly { value: UserRole; label: string }[] = [
  { value: "pilot", label: "Pilote (lecture seule)" },
  { value: "agent", label: "Agent de terrain" },
  { value: "cartographer", label: "Cartographe" },
  { value: "admin", label: "Administrateur" },
  // Contest « Ma ville, mon patrimoine » (participants register themselves by SMS).
  { value: "moderator", label: "Modérateur (concours)" },
  { value: "juror", label: "Juré (concours)" },
  { value: "referent", label: "Référent d'établissement (concours)" },
];

const loadSchools = (signal: AbortSignal) => listContestSchools({}, signal);

/** School of a contest referent (they validate the parental consents of its pupils). */
function SchoolSelect({ value, onChange, disabled, id }: { value: number | null; onChange: (schoolId: number | null) => void; disabled?: boolean; id?: string }) {
  const { state } = useAsync(loadSchools);
  return (
    <select id={id} aria-label="Établissement du référent" value={value ?? ""} disabled={disabled} onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)} className={INPUT_CLASS}>
      <option value="">{state.status === "loading" ? "Chargement…" : "Choisir l'établissement…"}</option>
      {state.status === "success" &&
        state.data.map((school) => (
          <option key={school.id} value={school.id}>
            {school.name}
          </option>
        ))}
    </select>
  );
}

function UserRow({ user, isSelf, onChanged }: { user: AuthUser; isSelf: boolean; onChanged: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Becoming a referent needs a school first. */
  const [pendingReferent, setPendingReferent] = useState(false);

  const apply = async (changes: { role?: UserRole; is_active?: boolean; school_id?: number | null }) => {
    setSaving(true);
    setError(null);
    try {
      await updateUser(user.id, changes);
      onChanged();
    } catch (failure) {
      setError(toError(failure).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="space-y-2 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {user.name} {isSelf && <span className="text-xs text-muted">(vous)</span>}
          </p>
          <p className="truncate text-xs text-muted">{user.email ?? user.phone}</p>
        </div>
        <StatusBadge tone={user.is_active ? "success" : "neutral"}>{user.is_active ? "Actif" : "Désactivé"}</StatusBadge>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Rôle de ${user.name}`}
          value={pendingReferent ? "referent" : user.role}
          // A contest participant (phone account) keeps its role: the API refuses any change.
          disabled={saving || isSelf || user.role === "participant"}
          onChange={(event) => {
            const next = event.target.value as UserRole;
            if (next === "referent") setPendingReferent(true);
            else void apply({ role: next });
          }}
          className={`${INPUT_CLASS} w-auto flex-1`}
        >
          {user.role === "participant" && <option value="participant">Participant (concours)</option>}
          {ROLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {!isSelf && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void apply({ is_active: !user.is_active })}
            className="rounded-md border border-border px-2.5 py-1.5 text-xs text-muted hover:bg-surface-hover disabled:opacity-50"
          >
            {user.is_active ? "Désactiver" : "Réactiver"}
          </button>
        )}
      </div>
      {(user.role === "referent" || pendingReferent) && (
        <SchoolSelect
          value={user.school?.id ?? null}
          disabled={saving}
          onChange={(schoolId) => {
            if (schoolId !== null) void apply({ role: "referent", school_id: schoolId });
          }}
        />
      )}
      {user.last_login_at && (
        <p className="text-[11px] text-muted">Dernière connexion : {new Date(user.last_login_at).toLocaleString("fr-FR")}</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

/** New account: name, e-mail, role and a temporary password, replaced by the user at the first login. */
function CreateUserForm({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("agent");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [schoolId, setSchoolId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      const created = await createUser({ name, email, role, password, password_confirmation: confirmation, school_id: role === "referent" ? schoolId : null });
      setMessage({ tone: "success", text: `Compte créé pour ${created.email ?? created.name} (${created.role_label}). Communiquez-lui le mot de passe provisoire : il devra en choisir un nouveau à sa première connexion.` });
      setName("");
      setEmail("");
      setPassword("");
      setConfirmation("");
      onCreated();
    } catch (error) {
      if (error instanceof HttpError && Object.keys(error.fieldErrors).length > 0) setErrors(error.fieldErrors);
      else setMessage({ tone: "error", text: toError(error).message });
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <Button variant="primary" icon={UserPlus} onClick={() => setOpen(true)} className="w-full">
        Créer un utilisateur
      </Button>
    );
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3 rounded-lg border border-border p-3" noValidate aria-label="Créer un utilisateur">
      <h3 className="text-sm font-semibold">Nouvel utilisateur</h3>
      <FormField label="Nom" required errors={errors.name}>
        {(control) => <input {...control} value={name} onChange={(event) => setName(event.target.value)} className={INPUT_CLASS} />}
      </FormField>
      <FormField label="Adresse e-mail" required errors={errors.email}>
        {(control) => <input {...control} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" className={INPUT_CLASS} />}
      </FormField>
      <FormField label="Rôle" required errors={errors.role}>
        {(control) => (
          <select {...control} value={role} onChange={(event) => setRole(event.target.value as UserRole)} className={INPUT_CLASS}>
            {ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </FormField>
      {role === "referent" && (
        <FormField label="Établissement" required errors={errors.school_id}>
          {(control) => <SchoolSelect id={control.id} value={schoolId} onChange={setSchoolId} />}
        </FormField>
      )}
      <FormField label="Mot de passe provisoire" required errors={errors.password} hint="10 caractères minimum, lettres et chiffres. L'utilisateur devra le remplacer à sa première connexion.">
        {(control) => (
          <input {...control} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" className={INPUT_CLASS} />
        )}
      </FormField>
      <FormField label="Confirmer le mot de passe" required>
        {(control) => (
          <input {...control} type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" className={INPUT_CLASS} />
        )}
      </FormField>
      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={`text-xs ${message.tone === "error" ? "text-danger" : "text-success"}`}>
          {message.text}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={() => setOpen(false)} disabled={saving}>
          Fermer
        </Button>
        <Button type="submit" variant="primary" icon={UserPlus} disabled={saving}>
          {saving ? "Création…" : "Créer le compte"}
        </Button>
      </div>
    </form>
  );
}

/** Administrators: accounts, roles and activation. Every change is checked and journaled by the API. */
export function UserAdminPanel() {
  const { user: current } = useAuth();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<UserRole | "">("");
  const debouncedQuery = useDebouncedValue(query.trim(), 250);
  const loader = useCallback((signal: AbortSignal) => listUsers({ q: debouncedQuery, role }, signal), [debouncedQuery, role]);
  const { state, reload } = useAsync(loader);

  return (
    <div className="space-y-3">
      <CreateUserForm onCreated={reload} />
      <p className="text-xs leading-relaxed text-muted">
        Il n&apos;y a pas d&apos;inscription publique : les comptes sont créés ici. Changer un rôle ou désactiver un compte ferme ses sessions
        ouvertes. Vous ne pouvez pas modifier votre propre rôle.
      </p>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nom ou e-mail…"
          aria-label="Rechercher un utilisateur"
          className={`${INPUT_CLASS} pl-8`}
        />
      </div>
      <select aria-label="Filtrer par rôle" value={role} onChange={(event) => setRole(event.target.value as UserRole | "")} className={INPUT_CLASS}>
        <option value="">Tous les rôles</option>
        {ROLE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      {state.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-xs text-danger">
          {state.error.message}
        </p>
      )}
      {state.status === "success" && (
        <>
          <p className="text-xs text-muted">
            {state.data.meta.total} compte{state.data.meta.total > 1 ? "s" : ""}
          </p>
          <ul className="divide-y divide-border" aria-label="Utilisateurs">
            {state.data.data.map((user) => (
              <UserRow key={`${user.id}-${user.role}-${user.is_active}`} user={user} isSelf={user.id === current?.id} onChanged={reload} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
