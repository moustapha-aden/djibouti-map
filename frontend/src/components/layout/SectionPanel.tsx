import { OverviewPanel } from "@/components/dashboard/OverviewPanel";
import { GeographyLevelPanel } from "@/components/geography/GeographyLevelPanel";
import { LayerControl } from "@/components/map/LayerControl";
import { PanelHeader } from "@/components/ui/PanelHeader";
import { getNavItem, SECTION_GEO_LEVEL } from "@/config/navigation";
import type { BackendStatus } from "@/types/api";
import type { AsyncState } from "@/types/async";
import type { DatasetAvailabilityMap } from "@/types/geography";
import type { SectionId } from "@/types/navigation";

import { SettingsPanel } from "./SettingsPanel";

interface SectionPanelProps {
  section: Exclude<SectionId, "explore">;
  backend: AsyncState<BackendStatus>;
  datasets: AsyncState<DatasetAvailabilityMap>;
  onReloadBackend: () => void;
  onClose: () => void;
}

/** Left contextual panel displaying the content of the active navigation section. */
export function SectionPanel({ section, backend, datasets, onReloadBackend, onClose }: SectionPanelProps) {
  const geoLevel = SECTION_GEO_LEVEL[section];

  return (
    <>
      <PanelHeader title={getNavItem(section).label} onClose={onClose} />
      <div className="flex-1 overflow-y-auto p-4">
        {section === "home" && <OverviewPanel backend={backend} datasets={datasets} />}
        {geoLevel && <GeographyLevelPanel level={geoLevel} datasets={datasets} />}
        {section === "layers" && <LayerControl datasets={datasets} />}
        {section === "settings" && <SettingsPanel backend={backend} onReloadBackend={onReloadBackend} />}
      </div>
    </>
  );
}
