import type { SessionState, SessionSummary, SidebarTab } from "../lib/types";
import { MOCK_SESSIONS } from "../lib/mock";
import { formatDuration, formatTokens } from "../lib/format";

const TABS: { id: SidebarTab; label: string }[] = [
  { id: "context", label: "context" },
  { id: "plan", label: "plan" },
  { id: "changes", label: "changes" },
];

export interface RailMeta {
  workspace?: string;
  branch?: string;
  model?: string;
  editPolicy?: string;
  sessionId?: string;
  connected?: boolean;
}

interface RailPanelProps {
  state: SessionState;
  tab: SidebarTab;
  setTab: (tab: SidebarTab) => void;
  meta?: RailMeta;
}

export function RailPanel({ state, tab, setTab, meta }: RailPanelProps) {
  const done = state.plan.filter((step) => step.done).length;
  const activeIndex = state.plan.findIndex((step) => !step.done);
  const branch = meta?.branch?.trim();
  const model = meta?.model?.trim();
  const policy =
    state.mode === "ask" ? "read-only" : (meta?.editPolicy?.trim() ?? "");

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Session details">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            tabIndex={tab === item.id ? 0 : -1}
            className={tab === item.id ? "on" : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
            {item.id === "plan" && state.plan.length > 0
              ? ` ${done}/${state.plan.length}`
              : ""}
          </button>
        ))}
      </div>
      <div className="pane" role="tabpanel">
        {tab === "context" && (
          <div className="context-pane">
            <div className="pane-label">session</div>
            <div className="kv">
              <span className="k">status</span>
              <span className="mono">
                {meta?.connected === undefined
                  ? "…"
                  : meta.connected
                    ? "live"
                    : "offline"}
              </span>
            </div>
            {meta?.workspace && (
              <div className="kv">
                <span className="k">workspace</span>
                <span className="mono kv-value">{meta.workspace}</span>
              </div>
            )}
            {branch && branch !== "—" && (
              <div className="kv">
                <span className="k">branch</span>
                <span className="mono kv-value">{branch}</span>
              </div>
            )}
            {model && model !== "…" && (
              <div className="kv">
                <span className="k">model</span>
                <span className="mono kv-value">{model}</span>
              </div>
            )}
            <div className="kv">
              <span className="k">mode</span>
              <span className="mono">{state.mode}</span>
            </div>
            {policy && (
              <div className="kv">
                <span className="k">policy</span>
                <span className="mono">{policy}</span>
              </div>
            )}
            {meta?.sessionId && (
              <div className="kv">
                <span className="k">session</span>
                <span className="mono kv-value">{meta.sessionId}</span>
              </div>
            )}
            <div className="kv">
              <span className="k">tokens</span>
              <span className="mono">{formatTokens(state.tokens)}</span>
            </div>
            <div className="kv">
              <span className="k">elapsed</span>
              <span className="mono">{formatDuration(state.elapsed)}</span>
            </div>
            {state.contextFiles.length > 0 && (
              <>
                <div className="pane-label context-files-label">context</div>
                {state.contextFiles.map((file) => (
                  <div key={file} className="mono muted kv-value">
                    {file}
                  </div>
                ))}
              </>
            )}
          </div>
        )}
        {tab === "plan" &&
          (state.plan.length === 0 ? (
            <span className="dim">No plan yet.</span>
          ) : (
            <ul>
              {state.plan.map((step, index) => {
                const className = step.done
                  ? "done"
                  : index === activeIndex
                    ? "active"
                    : undefined;
                return (
                  <li key={step.text} className={className}>
                    <span className="mark">{step.done ? "✓" : index + 1}</span>
                    {step.text}
                  </li>
                );
              })}
            </ul>
          ))}
        {tab === "changes" &&
          (state.changes.length === 0 ? (
            <span className="dim">No changes yet.</span>
          ) : (
            <div className="changes-pane">
              {state.changes.map((change) => (
                <div key={change.path} className="mono change-row">
                  <div className="kv-value">{change.path}</div>
                  <div>
                    <span className="success">+{change.added}</span>{" "}
                    <span className="danger">−{change.removed}</span>
                  </div>
                </div>
              ))}
            </div>
          ))}
      </div>
    </>
  );
}

interface RailsDrawerProps {
  open: boolean;
  state: SessionState;
  tab: SidebarTab;
  setTab: (tab: SidebarTab) => void;
  meta?: RailMeta;
  onClose: () => void;
}

export function RailsDrawer({
  open,
  state,
  tab,
  setTab,
  meta,
  onClose,
}: RailsDrawerProps) {
  if (!open) return null;
  return (
    <div className="overlay" onClick={onClose}>
      <aside
        className="rail-drawer"
        onClick={(event) => event.stopPropagation()}
        aria-label="Plan and context"
      >
        <div className="rail-drawer-header">
          <span className="mono">session details</span>
          <span className="spacer" />
          <button onClick={onClose}>close · esc</button>
        </div>
        <div className="rail-drawer-body">
          <RailPanel state={state} tab={tab} setTab={setTab} meta={meta} />
        </div>
      </aside>
    </div>
  );
}

interface CompactPlanProps {
  state: SessionState;
  onOpen: () => void;
}

export function CompactPlan({ state, onOpen }: CompactPlanProps) {
  const done = state.plan.filter((step) => step.done).length;
  const active = state.plan.find((step) => !step.done)?.text;
  const label = state.plan.length ? `${done}/${state.plan.length}` : "—";
  const summary =
    state.phase === "rejected"
      ? "rejected"
      : state.phase === "stopped"
        ? "stopped"
        : state.plan.length === 0
          ? state.mode === "ask"
            ? "read-only"
            : "no plan yet"
          : done === state.plan.length
            ? "all steps complete"
            : (active ?? "…");
  return (
    <div className="compact-plan">
      <span className="label">plan {label}</span>
      <span className="active">{summary}</span>
      <button onClick={onOpen}>details</button>
    </div>
  );
}

interface SessionsDrawerProps {
  open: boolean;
  sessions?: SessionSummary[];
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function SessionsDrawer({
  open,
  sessions = MOCK_SESSIONS,
  onClose,
  onSelect,
}: SessionsDrawerProps) {
  if (!open) return null;
  return (
    <div className="overlay" onClick={onClose}>
      <aside
        className="rail-drawer"
        style={{ marginRight: "auto", marginLeft: 0 }}
        onClick={(event) => event.stopPropagation()}
        aria-label="Sessions"
      >
        <div className="rail-drawer-header">
          <span className="mono">sessions</span>
          <span className="spacer" />
          <button onClick={onClose}>close · esc</button>
        </div>
        <div className="rail-drawer-body" style={{ padding: "14px" }}>
          {sessions.length === 0 && <p className="dim">No sessions yet.</p>}
          {sessions.map((session) => (
            <button
              key={session.id}
              className="session-row"
              onClick={() => {
                onSelect(session.id);
                onClose();
              }}
            >
              <span className="title">{session.title}</span>
              <span className="meta">{session.workspace}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
