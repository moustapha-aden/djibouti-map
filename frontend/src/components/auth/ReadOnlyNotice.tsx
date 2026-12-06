import { Lock } from "lucide-react";

import { useAuth } from "@/hooks/useAuth";

/**
 * Shown instead of the editing controls to signed-in users without the permission.
 * Visitors see nothing: the public map never mentions accounts.
 */
export function ReadOnlyNotice() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <p className="flex items-start gap-2 rounded-md border border-border bg-surface-hover/50 px-3 py-2 text-[11px] leading-relaxed text-muted">
      <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>Consultation seule : votre rôle ({user.role_label}) ne permet pas de modifier ces données.</span>
    </p>
  );
}
