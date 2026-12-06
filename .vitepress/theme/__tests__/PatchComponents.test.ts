import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { renderToString } from "vue/server-renderer";
import { createSSRApp, h, nextTick } from "vue";
import PatchList from "../components/PatchList.vue";
import PatchHistory from "../components/PatchHistory.vue";
import { buildPatches, type RawVersion } from "../patches";

const raw = (version: string, date: string): RawVersion => ({ version, releaseDate: date });

const patches = buildPatches(
  [
    raw("1.0.0", "2026-12-11"),
    raw("0.5.5f", "2026-11-05"),
    raw("0.5.5e", "2026-10-05"),
    raw("0.5.5", "2026-09-04"),
    raw("0.5.4", "2026-06-25"),
    raw("0.5.0", "2026-05-29"),
    raw("0.4.0l", "2026-05-01"),
  ],
  { "0.5.5f": "https://www.pathofexile.com/forum/view-thread/4012719" },
  "2026-12-05",
);

describe("PatchList", () => {
  it("shows at most `limit` patches, newest first", () => {
    const w = mount(PatchList, { props: { patches, limit: 3 } });
    const cards = w.findAll(".patch-card");
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => c.find(".version").text())).toEqual(["1.0.0", "0.5.5f", "0.5.5e"]);
  });

  it("tags the upcoming release and the newest released patch", () => {
    const w = mount(PatchList, { props: { patches, limit: 3 } });
    const cards = w.findAll(".patch-card");
    expect(cards[0].find(".tag.upcoming").exists()).toBe(true);
    expect(cards[1].find(".tag.latest").exists()).toBe(true);
    expect(w.findAll(".tag.latest")).toHaveLength(1);
  });

  it("links to official notes, falling back to the wiki", () => {
    const w = mount(PatchList, { props: { patches, limit: 3 } });
    const hrefs = w.findAll(".patch-card").map((c) => c.attributes("href"));
    expect(hrefs[1]).toBe("https://www.pathofexile.com/forum/view-thread/4012719");
    expect(hrefs[2]).toBe("https://www.poe2wiki.net/wiki/Version_0.5.5e");
  });

  it("adds relative dates after mount", async () => {
    const w = mount(PatchList, { props: { patches, limit: 2 } });
    await nextTick();
    expect(w.find(".meta").text()).toMatch(/ago|in \d+ days|today|tomorrow|yesterday/);
  });

  it("shows Steam-only posts with their title and a New badge", () => {
    const steamPost = {
      ...patches[1],
      version: "",
      title: "Forbidden Rites Patch Notes",
      source: "steam" as const,
      wikiUrl: "https://store.steampowered.com/news/app/2694490/view/42",
      notesUrl: null,
    };
    const w = mount(PatchList, { props: { patches: [steamPost, ...patches.slice(1)], limit: 2 } });
    const [first, second] = w.findAll(".patch-card");
    expect(first.find(".version").text()).toBe("New");
    expect(first.find(".title").text()).toContain("Forbidden Rites Patch Notes");
    expect(first.find(".title").text()).toContain("Latest");
    expect(first.find(".meta").text()).toContain("via Steam");
    expect(first.attributes("href")).toBe("https://store.steampowered.com/news/app/2694490/view/42");
    expect(second.find(".tag.latest").exists()).toBe(false);
  });

  it("renders the fallback slot when there are no patches", () => {
    const w = mount(PatchList, {
      props: { patches: [] },
      slots: { default: '<p class="fallback">Forum link</p>' },
    });
    expect(w.find(".patch-card").exists()).toBe(false);
    expect(w.find(".fallback").exists()).toBe(true);
  });

  it("renders on the server without relative dates", async () => {
    const html = await renderToString(createSSRApp({ render: () => h(PatchList, { patches, limit: 2 }) }));
    expect(html).toContain("0.5.5f");
    expect(html).not.toMatch(/days ago/);
  });
});

describe("PatchHistory", () => {
  it("groups by series with the newest group open", () => {
    const w = mount(PatchHistory, { props: { patches } });
    const groups = w.findAll("details");
    expect(groups.map((g) => g.find(".series-name").text())).toEqual(["1.0.x", "0.5.x", "0.4.x"]);
    expect(groups.map((g) => g.attributes("open") !== undefined)).toEqual([true, false, false]);
    expect(groups[1].findAll("li")).toHaveLength(5);
  });

  it("shows the official link only when known, and always the wiki link", () => {
    const w = mount(PatchHistory, { props: { patches } });
    const rows = w.findAll("li");
    const linksFor = (version: string) =>
      rows.find((r) => r.find(".version").text() === version)!.findAll(".links a").map((a) => a.text());
    expect(linksFor("0.5.5f")).toEqual(["Official notes", "Wiki"]);
    expect(linksFor("0.5.4")).toEqual(["Wiki"]);
  });

  it("renders the fallback slot when there are no patches", () => {
    const w = mount(PatchHistory, {
      props: { patches: [] },
      slots: { default: '<p class="fallback">Unavailable</p>' },
    });
    expect(w.find("details").exists()).toBe(false);
    expect(w.find(".fallback").exists()).toBe(true);
  });

  it("renders on the server", async () => {
    const html = await renderToString(createSSRApp({ render: () => h(PatchHistory, { patches }) }));
    expect(html).toContain("0.4.0l");
  });
});
