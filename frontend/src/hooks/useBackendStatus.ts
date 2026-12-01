import { fetchBackendStatus } from "@/services/backendService";

import { useAsync } from "./useAsync";

export function useBackendStatus() {
  return useAsync(fetchBackendStatus);
}
