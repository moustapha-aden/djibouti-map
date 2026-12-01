import { OverviewPanel } from "@/components/dashboard/OverviewPanel";
import { GeographyExplorer } from "@/components/geography/GeographyExplorer";
import { InfrastructureExplorer } from "@/components/infrastructure/InfrastructureExplorer";
import { LayerControl } from "@/components/map/LayerControl";
import { PanelHeader } from "@/components/ui/PanelHeader";
import { getNavItem, SECTION_GEO_LEVEL } from "@/config/navigation";
import type { BackendStatus } from "@/types/api";
import type { AsyncState } from "@/types/async";
import type { SectionId } from "@/types/navigation";

import { SettingsPanel } from "./SettingsPanel";

interface SectionPanelProps {
  section: Exclude<SectionId, "explore">;
  backend: AsyncState<BackendStatus>;
  onReloadBackend: () => void;
  onClose: () => void;
}

/** Left contextual panel displaying the content of the active navigation section. */
export function SectionPanel({ section, backend, onReloadBackend, onClose }: SectionPanelProps) {
  const geoLevel = SECTION_GEO_LEVEL[section];

  return (
    <>
      <PanelHeader title={getNavItem(section).label} onClose={onClose} />
      <div className="flex-1 overflow-y-auto p-4">
        {section === "home" && <OverviewPanel backend={backend} />}
        {geoLevel && <GeographyExplorer key={geoLevel} level={geoLevel} />}
        {section === "infrastructure" && <InfrastructureExplorer />}
        {section === "layers" && <LayerControl />}
        {section === "settings" && <SettingsPanel backend={backend} onReloadBackend={onReloadBackend} />}
      </div>
    </>
  );
}
