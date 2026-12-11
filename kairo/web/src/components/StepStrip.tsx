import type { Change, Phase, PlanStep } from "../lib/types";

const STEPS = ["ask", "explore", "plan", "approve", "diff", "verify", "result"];

interface StepStripProps {
  phase: Phase;
  plan: PlanStep[];
  changes: Change[];
  verificationCount: number;
}

export function StepStrip({
  phase,
  plan,
  changes,
  verificationCount,
}: StepStripProps) {
  let current = 0;
  if (phase === "awaiting_approval") {
    current = 3;
  } else if (
    phase === "completed" ||
    phase === "rejected" ||
    phase === "stopped" ||
    phase === "error"
  ) {
    current = 6;
  } else if (verificationCount > 0) {
    current = 5;
  } else if (changes.length > 0) {
    current = 4;
  } else if (plan.length > 0) {
    current = 2;
  } else if (phase === "running") {
    current = 1;
  }

  return (
    <div className="step-strip" aria-label="Run progress">
      {STEPS.map((step, index) => (
        <span
          key={step}
          className={
            index < current ? "done" : index === current ? "cur" : undefined
          }
        >
          {step}
        </span>
      ))}
    </div>
  );
}
