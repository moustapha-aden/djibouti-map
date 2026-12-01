import { MousePointerClick } from "lucide-react";

import { PanelHeader } from "@/components/ui/PanelHeader";

interface SelectionPanelProps {
  onClose: () => void;
}

/** Right-hand panel showing the selected geographic area. */
export function SelectionPanel({ onClose }: SelectionPanelProps) {
  return (
    <>
      <PanelHeader title="Informations" subtitle="Zone géographique sélectionnée" onClose={onClose} />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-surface-hover text-muted">
          <MousePointerClick className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-medium">Aucune zone sélectionnée</p>
        <p className="text-xs leading-relaxed text-muted">
          Sélectionnez une région, un district ou un quartier sur la carte pour afficher son nom, son
          type, ses informations géographiques et ses statistiques.
        </p>
      </div>
    </>
  );
}
