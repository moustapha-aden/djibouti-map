import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { useAsync } from "@/hooks/useAsync";
import { listAuditLogs } from "@/services/adminService";
import type { AuditLogEntry } from "@/types/auth";

export const ACTION_LABELS: Record<string, string> = {
  created: "Création",
  updated: "Modification",
  deleted: "Suppression",
  imported: "Import",
  login: "Connexion",
  logout: "Déconnexion",
  login_failed: "Échec de connexion",
  login_refused: "Connexion refusée (compte désactivé)",
  registered: "Inscription",
  profile_updated: "Profil modifié",
  password_changed: "Mot de passe changé",
  role_changed: "Rôle modifié",
  user_activated: "Compte réactivé",
  user_deactivated: "Compte désactivé",
  user_created: "Compte créé",
  validated: "Adresse validée",
  rejected: "Adresse rejetée",
};

const SUBJECT_LABELS: Record<string, string> = {
  region: "Région",
  district: "District",
  neighborhood: "Quartier",
  facility: "Équipement",
  user: "Utilisateur",
  command: "Commande",
  street: "Rue",
  address: "Adresse",
};

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "∅";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

/** {field: {old, new}} pairs are shown as "field : old → new"; other details as "field : value". */
function Changes({ changes }: { changes: Record<string, unknown> }) {
  return (
    <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-muted">
      {Object.entries(changes).map(([field, value]) => {
        const pair = value !== null && typeof value === "object" && "old" in value && "new" in value ? (value as { old: unknown; new: unknown }) : null;
        return (
          <li key={field} className="break-words">
            {field} : {pair ? `${formatValue(pair.old)} → ${formatValue(pair.new)}` : formatValue(value)}
          </li>
        );
      })}
    </ul>
  );
}

function Entry({ entry }: { entry: AuditLogEntry }) {
  return (
    <li className="py-2.5 text-xs">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{ACTION_LABELS[entry.action] ?? entry.action}</span>
        <time dateTime={entry.created_at} className="shrink-0 text-[11px] text-muted">
          {new Date(entry.created_at).toLocaleString("fr-FR")}
        </time>
      </div>
      {entry.subject_label && (
        <p className="text-muted">
          {entry.subject_type ? `${SUBJECT_LABELS[entry.subject_type] ?? entry.subject_type} : ` : ""}
          {entry.subject_label}
        </p>
      )}
      <p className="text-[11px] text-muted">
        Par {entry.actor ?? "visiteur non connecté"}
        {entry.ip_address ? ` · ${entry.ip_address}` : ""}
      </p>
      {entry.changes && Object.keys(entry.changes).length > 0 && <Changes changes={entry.changes} />}
    </li>
  );
}

/** Administrators: read-only activity journal (the database refuses any rewrite). */
export function AuditLogPanel() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const loader = useCallback((signal: AbortSignal) => listAuditLogs({ action, page }, signal), [action, page]);
  const { state } = useAsync(loader);

  return (
    <div className="space-y-3">
      <select
        aria-label="Filtrer par action"
        value={action}
        onChange={(event) => {
          setAction(event.target.value);
          setPage(1);
        }}
        className={INPUT_CLASS}
      >
        <option value="">Toutes les actions</option>
        {Object.entries(ACTION_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      {state.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-xs text-danger">
          {state.error.message}
        </p>
      )}
      {state.status === "success" &&
        (state.data.data.length === 0 ? (
          <p className="text-xs text-muted">Aucune entrée.</p>
        ) : (
          <>
            <ul className="divide-y divide-border" aria-label="Journal d'activité">
              {state.data.data.map((entry) => (
                <Entry key={entry.id} entry={entry} />
              ))}
            </ul>
            <div className="flex items-center justify-between text-xs text-muted">
              <Button icon={ChevronLeft} variant="ghost" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                Récentes
              </Button>
              <span>
                Page {state.data.meta.current_page} / {state.data.meta.last_page}
              </span>
              <Button variant="ghost" disabled={page >= state.data.meta.last_page} onClick={() => setPage((value) => value + 1)}>
                Anciennes
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>
          </>
        ))}
    </div>
  );
}
