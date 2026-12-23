import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildView, loadChallenges, type Challenge, type ChallengeView } from "@/lib/daily/data";
import { DailyCard } from "@/components/daily-card";

// The Daily card on Today (slice 35). Today's page renders `<DailyCard />`; nothing in this branch
// does yet, so the card is checked here: the component is run with its data call replaced and the
// result drawn to HTML.
vi.mock("@/lib/daily/data", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/daily/data")>()), loadChallenges: vi.fn() }));

const NOW = new Date("2026-12-10T17:00:00Z"); // 12:00 in New York
function view(name: string, over: Partial<Challenge> = {}, ticks: Array<[string, string]> = [], fill = true): ChallengeView {
  const challenge: Challenge = { id: `id-${name}`, name, length_days: 30, start_date: "2026-12-01", tracked_from: "2026-12-01", time_zone: "America/New_York", ended_on: null, ...over };
  const mustDos = ["a", "b"].map((k, n) => ({ id: `${name}-${k}`, challenge_id: challenge.id, title: k, area: null, link: null, position: n, added_on: challenge.tracked_from, removed_on: null }));
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"];
  const all = days.flatMap((day) => mustDos.map((m) => ({ must_do_id: m.id, day })));
  return buildView(challenge, mustDos, [...(fill ? all : []), ...ticks.map(([k, day]) => ({ must_do_id: `${name}-${k}`, day }))], [], NOW);
}
const draw = async () => renderToStaticMarkup(createElement("div", null, await DailyCard()));
const returns = (value: unknown) => vi.mocked(loadChallenges).mockResolvedValue(value as Awaited<ReturnType<typeof loadChallenges>>);

beforeEach(() => {
  vi.mocked(loadChallenges).mockReset();
});

describe("the Daily card", () => {
  it("is one link to /daily with a line per challenge: name, day and today's ticks", async () => {
    returns({ ok: true, value: [view("30-day reset", {}, [["a", "2026-12-10"]])] });
    const html = await draw();
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="/daily"');
    expect(html).toContain("30-day reset");
    expect(html).toContain("Day 10 of 30");
    expect(html).toContain("1 of 2 done today");
  });

  it("says Day 1 again after a missed day", async () => {
    returns({ ok: true, value: [view("Reset", { start_date: "2026-12-05", tracked_from: "2026-12-05" }, [], false)] });
    expect(await draw()).toContain("Day 1 again");
  });

  it("says Paused for a paused challenge", async () => {
    const v = view("Rest");
    const paused = buildView(v.challenge, v.mustDos, v.ticks, [{ id: "p", challenge_id: v.challenge.id, start_day: "2026-12-10", end_day: null, reason: "illness" }], NOW);
    returns({ ok: true, value: [paused] });
    const html = await draw();
    expect(html).toContain("Paused");
    expect(html).not.toContain("done today");
  });

  it("shows at most three lines and then +N more", async () => {
    returns({ ok: true, value: ["one", "two", "three", "four", "five"].map((n) => view(n)) });
    const html = await draw();
    expect(html.match(/class="dcard-line"/g)).toHaveLength(3);
    expect(html).toContain("+2 more");
    expect(html).not.toContain("four");
  });

  it("leaves finished challenges out", async () => {
    returns({ ok: true, value: [view("Done", { ended_on: "2026-12-05" })] });
    const html = await draw();
    expect(html).not.toContain("Done");
    expect(html).toContain("dcard-quiet");
  });

  it("is one quiet line that invites setting up Daily when there is no challenge", async () => {
    returns({ ok: true, value: [] });
    const html = await draw();
    expect(html).toContain('href="/daily"');
    expect(html).toContain("Set up a challenge");
  });

  it("draws nothing when the data fails to load, and never throws", async () => {
    returns({ ok: false, message: "x" });
    expect(await draw()).toBe("<div></div>");
    vi.mocked(loadChallenges).mockImplementation(() => {
      throw new Error("boom");
    });
    expect(await draw()).toBe("<div></div>");
  });
});
