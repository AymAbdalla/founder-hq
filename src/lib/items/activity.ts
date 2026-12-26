// Plan slice 40b (spec P44): the lines of a task's activity, in plain words. The lines are
// written by the database; this file only says them. Nothing here imports server code, so the
// wording can be tested by itself.
import { KIND_LABEL, PRIORITY_LABEL, STATE_LABEL, isItemKind, isItemState, isPriority } from "./input";

export type ActivityLine = {
  id: string;
  at: string;
  actor: "me" | "agent" | "system";
  // The connection's name, for a tool's line.
  label: string | null;
  action: "added" | "changed";
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  undone_at: string | null;
};

const short = (text: string | null): string => {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.length > 40 ? `${t.slice(0, 39)}…` : t;
};
const day = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function what(line: ActivityLine): string {
  if (line.action === "added") return "added this task";
  const { old_value: was, new_value: now } = line;
  switch (line.field) {
    case "title":
      return `renamed it from “${short(was)}” to “${short(now)}”`;
    case "notes":
      if (!now) return "cleared the notes";
      if (!was) return "added notes";
      return now.startsWith(was) ? "added to the notes" : "changed the notes";
    case "state":
      return isItemState(now) ? `moved it to ${STATE_LABEL[now]}` : "changed the state";
    case "priority":
      if (now === null) return "cleared the priority";
      return isPriority(now) ? `set the priority to ${PRIORITY_LABEL[now]}` : "changed the priority";
    case "kind":
      return isItemKind(now) ? `changed the kind to ${KIND_LABEL[now]}` : "changed the kind";
    case "due_date":
      if (now === null) return "cleared the date";
      return /^\d{4}-\d{2}-\d{2}$/.test(now) ? `set the date to ${day(now)}` : "changed the date";
    case "due_time":
      if (now === null) return "cleared the time";
      return /^\d{2}:\d{2}/.test(now) ? `set the time to ${now.slice(0, 5)}` : "changed the time";
    case "project_id":
      return now === null ? "moved it to the Inbox" : "moved it to another project";
    default:
      return "changed it";
  }
}

export function describeActivity(line: ActivityLine): { who: string; what: string } {
  const who = line.actor === "me" ? "You" : line.actor === "agent" ? (line.label ?? "An AI tool") : "Founder HQ";
  return { who, what: what(line) };
}

// Only a tool's change can be undone here; my own changes I can simply change back.
export function canUndo(line: ActivityLine): boolean {
  return line.actor === "agent" && line.undone_at === null;
}
