import { DIFFICULTY_LABELS, TREND_LABELS, type DifficultyLevel, type Trend } from "@/features/learning/difficulty-map";

export const LEVEL_STYLES: Record<DifficultyLevel, string> = {
  mastered: "bg-success-soft text-success",
  developing: "bg-warning-soft text-foreground",
  difficulty: "bg-danger-soft text-danger",
  insufficient: "bg-surface text-muted-foreground",
};

const LEVEL_SHORT: Record<DifficultyLevel, string> = {
  mastered: "D",
  developing: "ED",
  difficulty: "Dif",
  insufficient: "—",
};

const TREND_ICON: Record<Trend, string> = { up: "↑", down: "↓", stable: "→", unknown: "" };

export function formatPercent(value: number | null) {
  return value === null ? "—" : `${Math.round(value)}%`;
}

export function LevelBadge({ level }: { level: DifficultyLevel }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${LEVEL_STYLES[level]}`}>{DIFFICULTY_LABELS[level]}</span>;
}

export function TrendLabel({ trend }: { trend: Trend }) {
  if (trend === "unknown") return <span className="text-xs text-muted-foreground">{TREND_LABELS.unknown}</span>;
  const color = trend === "up" ? "text-success" : trend === "down" ? "text-danger" : "text-muted-foreground";
  return (
    <span className={`text-xs font-semibold ${color}`}>
      <span aria-hidden="true">{TREND_ICON[trend]} </span>
      {TREND_LABELS[trend]}
    </span>
  );
}

/** Célula do heatmap: cor + texto (não depende só da cor). */
export function LevelCell({ level, percentage, label }: { level: DifficultyLevel; percentage: number | null; label: string }) {
  return (
    <span
      className={`flex h-10 min-w-14 flex-col items-center justify-center rounded-md text-[11px] font-bold leading-tight ${LEVEL_STYLES[level]}`}
      title={label}
    >
      <span className="tabular-nums">{level === "insufficient" ? "—" : formatPercent(percentage)}</span>
      <span className="font-semibold opacity-80">{LEVEL_SHORT[level]}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function LevelLegend() {
  return (
    <ul className="flex flex-wrap gap-2 text-xs" aria-label="Legenda">
      {(Object.keys(DIFFICULTY_LABELS) as DifficultyLevel[]).map((level) => (
        <li key={level} className={`rounded-full px-2.5 py-1 font-semibold ${LEVEL_STYLES[level]}`}>
          {LEVEL_SHORT[level]} · {DIFFICULTY_LABELS[level]}
        </li>
      ))}
    </ul>
  );
}
