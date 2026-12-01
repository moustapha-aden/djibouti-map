import { StatusBadge } from "@/components/ui/StatusBadge";
import { DATA_STATUSES } from "@/config/geography";
import type { DataStatus } from "@/types/geography";

export function DataStatusBadge({ status }: { status: DataStatus }) {
  const { label, tone } = DATA_STATUSES[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

export function GeometryBadge({ hasGeometry }: { hasGeometry: boolean }) {
  return hasGeometry ? (
    <StatusBadge tone="success">Géométrie</StatusBadge>
  ) : (
    <StatusBadge tone="warning">Géométrie manquante</StatusBadge>
  );
}
