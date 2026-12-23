import { CheckCircle } from "lucide-react";
import type { PlanPoint } from "@/lib/utils/planCopy";

interface PlanPointsProps {
  points: readonly PlanPoint[];
  /** On a coloured card the text is white. */
  inverted?: boolean;
  /** One line above the points saying what the plan includes. */
  summary?: string;
}

/** A plan's selling points: the problem in bold, the solution under it. */
export function PlanPoints({ points, inverted = false, summary }: PlanPointsProps) {
  return (
    <div className="space-y-4 text-left">
      {summary && (
        <p className={`text-sm font-semibold ${inverted ? "text-white" : "text-foreground"}`}>{summary}</p>
      )}
      <ul className="space-y-3">
        {points.map((point) => (
          <li key={point.problem} className="flex items-start gap-2.5 text-sm">
            <CheckCircle className={`mt-0.5 h-4 w-4 shrink-0 ${inverted ? "text-white" : "text-emerald-500"}`} aria-hidden="true" />
            <span>
              <span className={`block font-semibold ${inverted ? "text-white" : "text-foreground"}`}>{point.problem}</span>
              <span className={inverted ? "text-white/85" : "text-muted-foreground"}>{point.solution}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
