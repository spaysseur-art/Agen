import { FileText, ShieldCheck, Eye, Target, Mail, Receipt, KanbanSquare, UserPlus, Wrench, Activity, PenLine, Calculator, Bot } from "lucide-react";

const ICONS: Record<string, typeof Bot> = {
  "file-text": FileText, "shield-check": ShieldCheck, eye: Eye, target: Target, mail: Mail, receipt: Receipt,
  kanban: KanbanSquare, "user-plus": UserPlus, wrench: Wrench, activity: Activity, "pen-line": PenLine, calculator: Calculator,
};

export function AgentIcon({ icon, color, size = 18, className = "" }: { icon: string | null; color: string; size?: number; className?: string }) {
  const Icon = (icon && ICONS[icon]) || Bot;
  return (
    <span className={`inline-flex items-center justify-center rounded-lg ${className}`} style={{ background: `${color}14`, color, width: size * 2, height: size * 2 }}>
      <Icon size={size} />
    </span>
  );
}
