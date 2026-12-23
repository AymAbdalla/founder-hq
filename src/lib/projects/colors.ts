// The colours a project can have (plan slice 32). A fixed, named set: the name is what is
// stored, and the stylesheet turns it into a light-mode and a dark-mode shade (`--pc-<name>` in
// globals.css). Red and green are left out on purpose: red already means overdue and green
// means done. A colour never stands alone on screen; the project's name is always beside it.
export const PROJECT_COLORS = ["blue", "violet", "pink", "orange", "teal", "gold", "brown", "slate"] as const;
export type ProjectColor = (typeof PROJECT_COLORS)[number];
export const PROJECT_COLOR_LABEL: Record<ProjectColor, string> = {
  blue: "Blue",
  violet: "Violet",
  pink: "Pink",
  orange: "Orange",
  teal: "Teal",
  gold: "Gold",
  brown: "Brown",
  slate: "Slate",
};

export function isProjectColor(value: unknown): value is ProjectColor {
  return typeof value === "string" && (PROJECT_COLORS as readonly string[]).includes(value);
}

// The colour for a new project when none was chosen: the least used one among the account's
// projects, the earliest in the list on a tie. So the first eight projects all differ.
export function nextProjectColor(used: (string | null)[]): ProjectColor {
  const counts = new Map<ProjectColor, number>(PROJECT_COLORS.map((c) => [c, 0]));
  for (const c of used) if (isProjectColor(c)) counts.set(c, (counts.get(c) ?? 0) + 1);
  let best: ProjectColor = PROJECT_COLORS[0];
  for (const c of PROJECT_COLORS) if ((counts.get(c) ?? 0) < (counts.get(best) ?? 0)) best = c;
  return best;
}
