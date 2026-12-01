import { RefreshCw } from "lucide-react";

import { API_BASE_URL } from "@/config/app";
import type { BackendStatus } from "@/types/api";
import type { AsyncState } from "@/types/async";

import { BackendStatusIndicator } from "./BackendStatusIndicator";

interface SettingsPanelProps {
  backend: AsyncState<BackendStatus>;
  onReloadBackend: () => void;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="truncate font-mono">{value}</dd>
    </div>
  );
}

export function SettingsPanel({ backend, onReloadBackend }: SettingsPanelProps) {
  const database = backend.status === "success" ? backend.data.database : null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">API Laravel</h3>
        <button
          type="button"
          onClick={onReloadBackend}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-accent hover:bg-accent/10"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          Actualiser
        </button>
      </div>

      <BackendStatusIndicator backend={backend} />

      <dl className="divide-y divide-border text-xs">
        <Row label="URL" value={API_BASE_URL} />
        {database && (
          <>
            <Row label="Base de données" value={database.connected ? database.driver : "non connectée"} />
            <Row
              label="PostGIS"
              value={database.postgis?.installed ? (database.postgis.version ?? "installé") : "non installé"}
            />
          </>
        )}
      </dl>

      {backend.status === "error" && (
        <p role="alert" className="text-xs text-danger">
          {backend.error.message}. Vérifiez que le backend est démarré (php artisan serve).
        </p>
      )}
    </section>
  );
}
