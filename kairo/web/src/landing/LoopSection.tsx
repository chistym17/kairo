import { CircleCheck, PencilLine, Search, ShieldCheck } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "../lib/cn";

const STEP_IDS = ["read", "propose", "approve", "verify"] as const;
type LoopStepId = (typeof STEP_IDS)[number];

function isLoopStep(value: string | null): value is LoopStepId {
  return value !== null && (STEP_IDS as readonly string[]).includes(value);
}

const STEP_ICONS = {
  read: Search,
  propose: PencilLine,
  approve: ShieldCheck,
  verify: CircleCheck,
} as const;

interface LoopStep {
  id: LoopStepId;
  label: string;
  heading: string;
  description: string;
  visual: ReactNode;
}

const STEPS: LoopStep[] = [
  {
    id: "read",
    label: "Read",
    heading: "Read the repo",
    description:
      "Search code and symbols, inspect relevant files, and detect project setup.",
    visual: (
      <div className="loop-trace">
        <div className="loop-trace-row">
          <span>search</span>
          <code>hybrid query → ranked paths</code>
        </div>
        <div className="loop-trace-row">
          <span>symbols</span>
          <code>extract definitions &amp; call sites</code>
        </div>
        <div className="loop-trace-row">
          <span>setup</span>
          <code>detect test &amp; build commands</code>
        </div>
      </div>
    ),
  },
  {
    id: "propose",
    label: "Propose",
    heading: "Propose a change",
    description: "Prepare a reviewable patch instead of writing silently.",
    visual: (
      <div className="loop-trace">
        <div className="loop-trace-row">
          <span>tool</span>
          <code>apply_patch</code>
        </div>
        <div className="loop-trace-row">
          <span>scope</span>
          <code>path, summary, reason</code>
        </div>
        <div className="loop-trace-row">
          <span>state</span>
          <code>waiting for approval</code>
        </div>
      </div>
    ),
  },
  {
    id: "approve",
    label: "Approve",
    heading: "Ask for approval",
    description:
      "Confirm policy pauses before the first edit; read-only mode denies writes entirely.",
    visual: (
      <div className="loop-mode-grid">
        <div className="loop-mode">
          <span className="loop-mode-name">ask</span>
          <strong>Read-only</strong>
          <p>Questions and inspection. Writes are denied.</p>
        </div>
        <div className="loop-mode">
          <span className="loop-mode-name loop-mode-name--signature">
            agent
          </span>
          <strong>Edits with approval</strong>
          <p>Policy pauses before the first edit.</p>
        </div>
      </div>
    ),
  },
  {
    id: "verify",
    label: "Verify",
    heading: "Edit and report",
    description:
      "Run relevant checks and report verified, unverified, or blocked.",
    visual: (
      <div className="loop-verify-list">
        <div>
          <span className="loop-status loop-status--ok">
            completed · verified
          </span>
          <p>Check ran and passed.</p>
        </div>
        <div>
          <span className="loop-status">completed · unverified</span>
          <p>No suitable check was available.</p>
        </div>
        <div>
          <span className="loop-status loop-status--stopped">
            verification blocked
          </span>
          <p>Environment or policy stopped the check.</p>
        </div>
      </div>
    ),
  },
];

export function LoopSection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const stepParam = searchParams.get("step");
  const [active, setActive] = useState<LoopStepId>(
    isLoopStep(stepParam) ? stepParam : "read",
  );
  const tabRefs = useRef<Partial<Record<LoopStepId, HTMLButtonElement | null>>>(
    {},
  );
  const activeStep = STEPS.find((step) => step.id === active) ?? STEPS[0];

  useEffect(() => {
    setActive(isLoopStep(stepParam) ? stepParam : "read");
  }, [stepParam]);

  const selectStep = (id: LoopStepId) => {
    setActive(id);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id === "read") next.delete("step");
        else next.set("step", id);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  const onTabKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % STEPS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + STEPS.length) % STEPS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = STEPS.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const next = STEPS[nextIndex];
    selectStep(next.id);
    tabRefs.current[next.id]?.focus();
  };

  return (
    <section
      id="how-it-works"
      className="landing-section landing-loop"
      aria-labelledby="loop-title"
    >
      <div className="landing-wrap">
        <div className="landing-section-head">
          <h2 id="loop-title">A small loop, with you in it.</h2>
          <p>Scoped work where you see the change before it happens.</p>
        </div>

        <div className="loop-shell">
          <div
            className="loop-tabs"
            role="tablist"
            aria-label="Kairo workflow steps"
          >
            {STEPS.map((step, index) => {
              const selected = active === step.id;
              const Icon = STEP_ICONS[step.id];
              return (
                <button
                  key={step.id}
                  ref={(node) => {
                    tabRefs.current[step.id] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`loop-tab-${step.id}`}
                  aria-selected={selected}
                  aria-controls="loop-panel"
                  tabIndex={selected ? 0 : -1}
                  className={cn("loop-tab", selected && "is-active")}
                  onClick={() => selectStep(step.id)}
                  onKeyDown={(event) => onTabKeyDown(event, index)}
                >
                  <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>{step.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className="loop-panel"
            id="loop-panel"
            role="tabpanel"
            aria-labelledby={`loop-tab-${active}`}
            tabIndex={0}
          >
            <div className="loop-panel-copy" key={activeStep.id}>
              <div>
                <h3>{activeStep.heading}</h3>
                <p>{activeStep.description}</p>
              </div>
              <div className="loop-panel-visual">{activeStep.visual}</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
