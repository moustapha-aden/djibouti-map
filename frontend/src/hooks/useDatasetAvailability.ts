import { checkAllDatasets } from "@/services/geojsonService";

import { useAsync } from "./useAsync";

export function useDatasetAvailability() {
  return useAsync(checkAllDatasets);
}
