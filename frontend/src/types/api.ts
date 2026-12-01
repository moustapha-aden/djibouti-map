/** Response of the Laravel endpoint GET /api/v1/status. */
export interface BackendStatus {
  name: string;
  api_version: string;
  status: "ok" | "degraded";
  database: {
    connected: boolean;
    driver: string;
    postgis: { installed: boolean; version: string | null } | null;
  };
  timestamp: string;
}
