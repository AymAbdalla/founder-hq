import { describe, expect, it } from "vitest";
import { isDailyId, linkHost, parseChallengeInput, parseMustDoInput, parseRuleInput } from "@/lib/daily/input";

const TODAY = "2026-12-22";

describe("must-do input", () => {
  it("accepts a title with an optional area and an http or https link", () => {
    expect(parseMustDoInput({ title: "  Walk for 20 minutes ", area: "fitness", link: "https://example.com/walk" })).toEqual({
      ok: true,
      value: { title: "Walk for 20 minutes", area: "fitness", link: "https://example.com/walk" },
    });
    expect(parseMustDoInput({ title: "Read", area: "", link: "" })).toEqual({ ok: true, value: { title: "Read", area: null, link: null } });
    expect(parseMustDoInput({ title: "Read", link: "http://example.com" }).ok).toBe(true);
  });

  it("refuses links that are not http or https, in plain words", () => {
    for (const link of ["javascript:alert(1)", "ftp://example.com", "example.com", "data:text/html,hi", "//example.com", " javascript:alert(1)"]) {
      const r = parseMustDoInput({ title: "x", link });
      expect(r.ok, link).toBe(false);
      if (!r.ok) expect(r.problems.join(" ")).toMatch(/https:\/\/ or http:\/\//);
    }
  });

  it("refuses a blank or long title, an unknown area and a long link", () => {
    expect(parseMustDoInput({ title: "  " }).ok).toBe(false);
    expect(parseMustDoInput({ title: "t".repeat(121) }).ok).toBe(false);
    expect(parseMustDoInput({ title: "t".repeat(120) }).ok).toBe(true);
    expect(parseMustDoInput({ title: "x", area: "money" }).ok).toBe(false);
    expect(parseMustDoInput({ title: "x", link: `https://example.com/${"a".repeat(500)}` }).ok).toBe(false);
  });

  it("shows the host name of a link", () => {
    expect(linkHost("https://www.example.com/workouts/1?x=1")).toBe("www.example.com");
    expect(linkHost("nonsense")).toBeNull();
  });
});

describe("challenge input", () => {
  const good = { name: " 30-day reset ", length: "30", start: "2026-12-22", mustDos: [{ title: "Read 10 pages", area: "character", link: "" }], tz: "America/New_York" };

  it("cleans a good challenge", () => {
    const r = parseChallengeInput(good, TODAY, "UTC");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toMatchObject({ name: "30-day reset", length_days: 30, start_date: "2026-12-22", time_zone: "America/New_York" });
  });

  it("falls back to the given zone when the browser's is not a real one", () => {
    const r = parseChallengeInput({ ...good, tz: "Not/AZone" }, TODAY, "Europe/Berlin");
    expect(r.ok && r.value.time_zone).toBe("Europe/Berlin");
  });

  it("refuses a bad name, length, date, and a start so far back that it would be finished", () => {
    for (const bad of [{ name: " " }, { name: "n".repeat(81) }, { length: "0" }, { length: "366" }, { length: "abc" }, { length: "2.5" }, { start: "2026-02-30" }, { start: "2026-10-01" }]) {
      expect(parseChallengeInput({ ...good, ...bad }, TODAY, "UTC").ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it("reports a bad must-do row, and skips empty rows", () => {
    expect(parseChallengeInput({ ...good, mustDos: [{ title: "", area: "", link: "" }, { title: "Ok", area: "", link: "" }] }, TODAY, "UTC")).toMatchObject({ ok: true });
    const bad = parseChallengeInput({ ...good, mustDos: [{ title: "Ok", area: "", link: "javascript:alert(1)" }] }, TODAY, "UTC");
    expect(bad.ok).toBe(false);
  });

  it("needs at least one must-do: with nothing to tick, no day could ever count", () => {
    for (const mustDos of [[], [{ title: " ", area: "", link: "" }], undefined]) {
      expect(parseChallengeInput({ ...good, mustDos }, TODAY, "UTC")).toEqual({ ok: false, problems: ["Add at least one must-do."] });
    }
  });

  it("refuses a link whose scheme is not lower case, as the database does", () => {
    for (const link of ["HTTPS://example.com/walk", "Http://example.com"]) {
      expect(parseMustDoInput({ title: "Walk", link })).toEqual({ ok: false, problems: ["A link has to start with https:// or http://."] });
    }
  });
});

describe("rule input and ids", () => {
  it("needs an area and a short body", () => {
    expect(parseRuleInput({ area: "work", body: " Ship something small every week " })).toEqual({ ok: true, value: { area: "work", body: "Ship something small every week" } });
    expect(parseRuleInput({ area: "", body: "x" }).ok).toBe(false);
    expect(parseRuleInput({ area: "work", body: "" }).ok).toBe(false);
    expect(parseRuleInput({ area: "work", body: "r".repeat(201) }).ok).toBe(false);
  });

  it("knows an id from nonsense", () => {
    expect(isDailyId("3f2b8a52-9d3e-4c5e-8a7f-0123456789ab")).toBe(true);
    expect(isDailyId("nope")).toBe(false);
  });
});
