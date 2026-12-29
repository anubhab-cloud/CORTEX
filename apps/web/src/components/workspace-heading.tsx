import type { LucideIcon } from "lucide-react";

export function WorkspaceHeading({
  icon: Icon,
  section,
  title,
  description,
}: {
  icon: LucideIcon;
  section: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="workspace-heading">
      <span className="workspace-heading-icon" aria-hidden="true">
        <Icon size={27} strokeWidth={1.6} />
      </span>
      <div>
        <div className="eyebrow">CORTEX / {section}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}
