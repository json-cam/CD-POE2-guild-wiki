import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { renderToString } from "vue/server-renderer";
import { createSSRApp, h } from "vue";
import Leaderboard from "../components/Leaderboard.vue";
import type { Entry, League } from "../leaderboard";

const entry = (id: string, over: Partial<Entry>): Entry => ({
  id,
  player: `Player-${id}`,
  character: `Char-${id}`,
  class: "Witch",
  level: 90,
  levelReachedAt: "2026-12-20",
  mode: "softcore",
  updatedAt: "2026-12-20",
  ...over,
});

const current: League = {
  league: "Current",
  status: "active",
  startedAt: "2026-12-11",
  sample: true,
  entries: [
    entry("a", { level: 97, ascendancy: "Infernalist", pobLink: "https://pobb.in/abc", updatedAt: "2026-12-29" }),
    entry("b", { level: 95, mode: "hardcore", class: "Monk", ascendancy: "Invoker" }),
    entry("c", { level: 93 }),
    entry("d", { level: 93 }),
    entry("e", { level: 80, mode: "hardcore", class: "Monk" }),
  ],
};

const archived: League = {
  league: "Old",
  status: "archived",
  startedAt: "2026-05-29",
  entries: [entry("z", { level: 99, levelReachedAt: "2026-06-20", updatedAt: "2026-06-20" })],
};

const rowsOf = (w: ReturnType<typeof mount>) =>
  w.findAll("tbody tr").filter((r) => !r.find(".empty").exists());
const ranksAndChars = (w: ReturnType<typeof mount>) =>
  rowsOf(w).map((r) => `${r.find(".rank-badge").text()}:${r.find(".character").text()}`);

describe("Leaderboard", () => {
  it("renders the first league ranked, with shared ranks for exact ties", () => {
    const w = mount(Leaderboard, { props: { leagues: [current, archived] } });
    expect(ranksAndChars(w)).toEqual(["1:Char-a", "2:Char-b", "3:Char-c", "3:Char-d", "5:Char-e"]);
  });

  it("styles the top 3 ranks", () => {
    const w = mount(Leaderboard, { props: { leagues: [current] } });
    expect(rowsOf(w).map((r) => r.classes().find((c) => ["gold", "silver", "bronze"].includes(c)) ?? "")).toEqual([
      "gold",
      "silver",
      "bronze",
      "bronze",
      "",
    ]);
  });

  it("shows class, ascendancy, mode and PoB link", () => {
    const w = mount(Leaderboard, { props: { leagues: [current] } });
    const first = rowsOf(w)[0];
    expect(first.text()).toContain("Infernalist (Witch)");
    expect(first.text()).toContain("Softcore");
    expect(first.find("a").attributes("href")).toBe("https://pobb.in/abc");
    expect(rowsOf(w)[2].find("a").exists()).toBe(false);
  });

  it("re-ranks within the mode filter", async () => {
    const w = mount(Leaderboard, { props: { leagues: [current] } });
    await w.findAll("select")[0].setValue("hardcore");
    expect(ranksAndChars(w)).toEqual(["1:Char-b", "2:Char-e"]);
  });

  it("filters by class, offering only classes in the league", async () => {
    const w = mount(Leaderboard, { props: { leagues: [current] } });
    const classSelect = w.findAll("select")[1];
    expect(classSelect.findAll("option").map((o) => o.text())).toEqual(["All classes", "Witch", "Monk"]);
    await classSelect.setValue("Monk");
    expect(ranksAndChars(w)).toEqual(["1:Char-b", "2:Char-e"]);
  });

  it("shows an empty row when filters match nothing", async () => {
    const w = mount(Leaderboard, { props: { leagues: [current] } });
    await w.findAll("select")[0].setValue("hcssf");
    expect(rowsOf(w)).toHaveLength(0);
    expect(w.find("td.empty").text()).toContain("No characters match");
  });

  it("switches league and resets filters", async () => {
    const w = mount(Leaderboard, { props: { leagues: [current, archived] } });
    const [leagueSelect, modeSelect] = w.findAll("select");
    await modeSelect.setValue("hardcore");
    await leagueSelect.setValue("Old");
    expect((w.findAll("select")[1].element as HTMLSelectElement).value).toBe("");
    expect(ranksAndChars(w)).toEqual(["1:Char-z"]);
    expect(leagueSelect.text()).toContain("Old (archived)");
  });

  it("hides the league picker with only one league", () => {
    const w = mount(Leaderboard, { props: { leagues: [current] } });
    expect(w.findAll("select")).toHaveLength(2);
  });

  it("shows the sample banner and last updated date", () => {
    const w = mount(Leaderboard, { props: { leagues: [current] } });
    expect(w.find(".sample-banner").exists()).toBe(true);
    expect(w.find(".updated").text()).toContain("last updated 2026-12-29");
  });

  it("shows no sample banner for real data", () => {
    const w = mount(Leaderboard, { props: { leagues: [archived] } });
    expect(w.find(".sample-banner").exists()).toBe(false);
  });

  it("shows an empty state with no leagues", () => {
    const w = mount(Leaderboard, { props: { leagues: [] } });
    expect(w.find("table").exists()).toBe(false);
    expect(w.find(".empty").text()).toContain("No leaderboard data yet");
  });

  it("renders on the server", async () => {
    const html = await renderToString(createSSRApp({ render: () => h(Leaderboard, { leagues: [current] }) }));
    expect(html).toContain("Char-a");
    expect(html).toContain("Infernalist (Witch)");
  });
});
