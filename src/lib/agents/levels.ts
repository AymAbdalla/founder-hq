// What a connection may do (spec P41). Shared by the settings pages and the agent address.
export const LEVELS = ["read", "add", "work"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { read: "Read only", add: "Read and add", work: "Work on tasks" };
export const LEVEL_HELP: Record<Level, string> = {
  read: "See your projects and tasks. Change nothing.",
  add: "Also add tasks and notes. A new task is yours and is marked with the tool's name.",
  work: "Also take tasks you assign to it, edit them and hand them back.",
};
// Offered when connecting. "Work on tasks" arrives with assigning (plan slice 41).
export const OFFERED_LEVELS: Level[] = ["read", "add"];
const RANK: Record<Level, number> = { read: 1, add: 2, work: 3 };
export const allows = (has: Level, needs: Level): boolean => RANK[has] >= RANK[needs];
export const isLevel = (v: unknown): v is Level => typeof v === "string" && (LEVELS as readonly string[]).includes(v);

export const AGENTS = ["claude", "codex", "other"] as const;
export type Agent = (typeof AGENTS)[number];
export const AGENT_LABEL: Record<Agent, string> = { claude: "Claude", codex: "Codex", other: "Another tool" };
export const isAgent = (v: unknown): v is Agent => typeof v === "string" && (AGENTS as readonly string[]).includes(v);

export const CONNECTION_LABEL_MAX = 80;
export const CONNECTION_LIMIT = 5;

// Set for a minute when a key is made, on the connect page's path only. While it is there the
// connect page does not send the person elsewhere, so the key stays on screen (it is shown once).
export const KEY_MADE_COOKIE = "hq-key-made";
