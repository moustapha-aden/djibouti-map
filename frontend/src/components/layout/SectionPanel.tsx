import { AddressingPanel } from "@/components/addressing/AddressingPanel";
import { AuditLogPanel } from "@/components/admin/AuditLogPanel";
import { UserAdminPanel } from "@/components/admin/UserAdminPanel";
import { AccountPanel } from "@/components/auth/AccountPanel";
import { RequirePermission } from "@/components/auth/RequirePermission";
import { ContestConsentPanel } from "@/components/contest/staff/ContestConsentPanel";
import { ContestDashboardPanel } from "@/components/contest/staff/ContestDashboardPanel";
import { ContestJudgingAdminPanel } from "@/components/contest/staff/ContestJudgingAdminPanel";
import { ContestJuryPanel } from "@/components/contest/staff/ContestJuryPanel";
import { ContestLibraryPanel } from "@/components/contest/staff/ContestLibraryPanel";
import { ContestModerationPanel } from "@/components/contest/staff/ContestModerationPanel";
import { ContestParticipantsPanel } from "@/components/contest/staff/ContestParticipantsPanel";
import { ContestReferencePanel } from "@/components/contest/staff/ContestReferencePanel";
import { ContestSettingsPanel } from "@/components/contest/staff/ContestSettingsPanel";
import { ContestTerritoryPanel } from "@/components/contest/staff/ContestTerritoryPanel";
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
        {section === "account" && <AccountPanel />}
        {section === "addressing" && (
          <RequirePermission permission="collect_addresses">
            <AddressingPanel />
          </RequirePermission>
        )}
        {section === "contest-dashboard" && (
          <RequirePermission permission="contest_monitor">
            <ContestDashboardPanel />
          </RequirePermission>
        )}
        {section === "contest-territory" && (
          <RequirePermission permission="contest_map">
            <ContestTerritoryPanel />
          </RequirePermission>
        )}
        {section === "contest-reference" && (
          <RequirePermission permission="contest_administer">
            <ContestReferencePanel />
          </RequirePermission>
        )}
        {section === "contest-moderation" && (
          <RequirePermission permission="contest_moderate">
            <ContestModerationPanel />
          </RequirePermission>
        )}
        {section === "contest-jury" && (
          <RequirePermission permission="contest_judge">
            <ContestJuryPanel />
          </RequirePermission>
        )}
        {section === "contest-judging" && (
          <RequirePermission permission="contest_administer">
            <ContestJudgingAdminPanel />
          </RequirePermission>
        )}
        {section === "contest-library" && (
          <RequirePermission permission="contest_administer">
            <ContestLibraryPanel />
          </RequirePermission>
        )}
        {section === "contest-participants" && (
          <RequirePermission permission="contest_administer">
            <ContestParticipantsPanel />
          </RequirePermission>
        )}
        {section === "contest-settings" && (
          <RequirePermission permission="contest_administer">
            <ContestSettingsPanel />
          </RequirePermission>
        )}
        {section === "contest-consents" && (
          <RequirePermission permission="contest_refer">
            <ContestConsentPanel />
          </RequirePermission>
        )}
        {section === "users" && (
          <RequirePermission permission="manage_users">
            <UserAdminPanel />
          </RequirePermission>
        )}
        {section === "activity" && (
          <RequirePermission permission="view_audit_logs">
            <AuditLogPanel />
          </RequirePermission>
        )}
      </div>
    </>
  );
}
