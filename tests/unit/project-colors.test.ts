import { describe, expect, it } from "vitest";
import { PROJECT_COLORS, PROJECT_COLOR_LABEL, isProjectColor, nextProjectColor } from "@/lib/projects/colors";
import { parseProjectInput } from "@/lib/projects/input";

// Plan slice 32: every project has a colour from a fixed set, so the Today cards and the
// calendar can show which project a task belongs to. The colour always sits beside the name.
describe("project colours", () => {
  it("offers eight named colours, each with a label in words", () => {
    expect(PROJECT_COLORS).toHaveLength(8);
    expect(new Set(PROJECT_COLORS).size).toBe(8);
    for (const c of PROJECT_COLORS) expect(PROJECT_COLOR_LABEL[c]).toMatch(/^[A-Z][a-z]+$/);
  });

  it("knows a colour from anything else", () => {
    expect(isProjectColor("teal")).toBe(true);
    for (const bad of ["", "red", "TEAL", "#ff0000", 3, null, undefined]) expect(isProjectColor(bad)).toBe(false);
  });

  it("picks the first colour nobody uses yet, in palette order", () => {
    expect(nextProjectColor([])).toBe(PROJECT_COLORS[0]);
    expect(nextProjectColor([PROJECT_COLORS[0], null, PROJECT_COLORS[2]])).toBe(PROJECT_COLORS[1]);
  });

  it("picks the least used colour once every colour is taken", () => {
    const used = [...PROJECT_COLORS, ...PROJECT_COLORS.filter((c) => c !== PROJECT_COLORS[5])];
    expect(nextProjectColor(used)).toBe(PROJECT_COLORS[5]);
  });
});

describe("parseProjectInput: colour", () => {
  it("keeps a chosen colour and leaves none as null, for the server to pick", () => {
    expect(parseProjectInput({ name: "Orbit", color: "pink" })).toMatchObject({ ok: true, value: { color: "pink" } });
    for (const none of [undefined, null, ""]) expect(parseProjectInput({ name: "Orbit", color: none })).toMatchObject({ ok: true, value: { color: null } });
  });

  it("refuses a colour that is not in the set", () => {
    expect(parseProjectInput({ name: "Orbit", color: "#123456" })).toEqual({ ok: false, problems: ["Choose a color from the list."] });
  });
});
