import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import type { BackendStatus } from "@/types/api";
import type { AsyncState } from "@/types/async";

interface BackendStatusIndicatorProps {
  backend: AsyncState<BackendStatus>;
}

export function getBackendStatusView(backend: AsyncState<BackendStatus>): { tone: StatusTone; label: string } {
  if (backend.status === "loading") return { tone: "neutral", label: "API : connexion…" };
  if (backend.status === "error") return { tone: "danger", label: "API hors ligne" };
  if (backend.data.status !== "ok") return { tone: "warning", label: "API dégradée" };
  return { tone: "success", label: "API connectée" };
}

export function BackendStatusIndicator({ backend }: BackendStatusIndicatorProps) {
  const { tone, label } = getBackendStatusView(backend);

  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
