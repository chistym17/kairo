import { useState } from "react";
import type { ActivityItem } from "../lib/types";

export function ActivityRow({ activity }: { activity: ActivityItem }) {
  const [open, setOpen] = useState(Boolean(activity.open));
  const status =
    activity.status === "done"
      ? "done"
      : activity.status === "failed"
        ? "failed"
        : "running";

  return (
    <details
      className="activity"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="tool">{activity.tool}</span>
        <span className="dim">{activity.arg}</span>
        <span className={`status ${status}`}>
          {status === "running" ? "…" : status}
        </span>
      </summary>
      {activity.body && <pre>{activity.body}</pre>}
    </details>
  );
}
