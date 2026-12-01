import { X } from "lucide-react";

import { IconButton } from "./IconButton";

interface PanelHeaderProps {
  title: string;
  subtitle?: string;
  onClose?: () => void;
}

export function PanelHeader({ title, subtitle, onClose }: PanelHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {onClose && <IconButton label="Fermer le panneau" icon={X} onClick={onClose} className="-mr-2 -mt-1" />}
    </header>
  );
}
