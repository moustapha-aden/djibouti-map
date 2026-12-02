import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";

import { LOGIN_PATH, useAuth } from "@/hooks/useAuth";
import type { UserPermissions } from "@/types/auth";

/**
 * Shows its children only to users holding the permission. Comfort only: the API
 * refuses the corresponding requests anyway (401 / 403).
 */
export function RequirePermission({ permission, children }: { permission: keyof UserPermissions; children: ReactNode }) {
  const { status, user, can } = useAuth();

  if (status === "loading") return <p className="text-xs text-muted">Vérification de la session…</p>;
  if (can(permission)) return children;

  return (
    <div role="alert" className="space-y-2 rounded-lg border border-border p-3 text-xs text-muted">
      <p className="flex items-center gap-2 font-medium text-foreground">
        <ShieldAlert className="size-4 text-warning" aria-hidden />
        Accès réservé
      </p>
      {user ? (
        <p>Votre rôle ne permet pas d&apos;accéder à cette section.</p>
      ) : (
        <p>
          Section réservée au personnel.{" "}
          <a href={LOGIN_PATH} className="text-accent hover:underline">
            Connexion
          </a>
        </p>
      )}
    </div>
  );
}
