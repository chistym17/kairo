import { useState } from "react";
import type { ActivityItem } from "../lib/types";

function activityDetail(activity: ActivityItem): string {
  const tool = activity.tool.trim();
  let detail = activity.arg.trim();
  if (!detail || detail === tool) return "";
  if (detail.toLowerCase().startsWith(`${tool.toLowerCase()} `)) {
    detail = detail.slice(tool.length).trim();
  }
  if (detail === tool) return "";
  return detail;
}

export function ActivityRow({ activity }: { activity: ActivityItem }) {
  const [open, setOpen] = useState(Boolean(activity.open));
  const status =
    activity.status === "done"
      ? "done"
      : activity.status === "failed"
        ? "failed"
        : "running";
  const detail = activityDetail(activity);

  return (
    <details
      className="activity"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="tool">{activity.tool}</span>
        {detail && <span className="dim">{detail}</span>}
        <span className={`status ${status}`}>
          {status === "running" ? "…" : status}
        </span>
      </summary>
      {activity.body && <pre>{activity.body}</pre>}
    </details>
  );
}
