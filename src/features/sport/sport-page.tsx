import { CheckSquare, ClipboardList, Dumbbell, BarChart3, Scale, FileText } from "lucide-react";
import { PageHeader } from "@/components/glass/page-header";
import { WidgetCard, type WidgetColor } from "@/features/dashboard/widget-card";

// Each section keeps one plate colour, the same family as the home widgets.
const sections: {
  path: string;
  label: string;
  sub: string;
  icon: typeof Dumbbell;
  color: WidgetColor;
}[] = [
  { path: "/sport/loggen", label: "Training", sub: "Loggen", icon: Dumbbell, color: "green" },
  { path: "/sport/plan", label: "Trainingsplan", sub: "Woche", icon: ClipboardList, color: "teal" },
  { path: "/sport/todos", label: "Aufgaben", sub: "Heute", icon: CheckSquare, color: "blue" },
  { path: "/sport/gewicht", label: "Gewicht", sub: "Verlauf", icon: Scale, color: "yellow" },
  {
    path: "/sport/statistiken",
    label: "Statistiken",
    sub: "Fortschritt",
    icon: BarChart3,
    color: "violet",
  },
  { path: "/sport/berichte", label: "Berichte", sub: "Pro Woche", icon: FileText, color: "orange" },
];

export function SportPage() {
  return (
    <div className="pb-28">
      <PageHeader kicker="Krafttraining & Körper" title="Sport" />
      <div className="grid auto-rows-[156px] grid-cols-2 gap-3 px-4">
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <WidgetCard key={s.path} color={s.color} title={s.label} sub={s.sub} to={s.path}>
              <Icon
                className="mt-auto ml-auto h-11 w-11 text-white/90"
                strokeWidth={1.6}
                aria-hidden
              />
            </WidgetCard>
          );
        })}
      </div>
    </div>
  );
}
