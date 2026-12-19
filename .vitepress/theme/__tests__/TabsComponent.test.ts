import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { renderToString } from "vue/server-renderer";
import { createSSRApp, h } from "vue";
import Tabs from "../components/Tabs.vue";

const tabs = [
  { id: "patches", label: "Patch Notes" },
  { id: "leaderboard", label: "Leaderboard" },
];
const slots = { patches: () => h("p", "patch list"), leaderboard: () => h("p", "board") };
const make = () => mount(Tabs, { props: { tabs, name: "home" }, slots, attachTo: document.body });

const panel = (w: ReturnType<typeof make>, id: string) => w.find(`#home-panel-${id}`).element as HTMLElement;
const visible = (w: ReturnType<typeof make>, id: string) => panel(w, id).style.display !== "none";

describe("Tabs", () => {
  it("shows the first tab by default", () => {
    const w = make();
    expect(visible(w, "patches")).toBe(true);
    expect(visible(w, "leaderboard")).toBe(false);
    expect(w.find("#home-tab-patches").attributes("aria-selected")).toBe("true");
    w.unmount();
  });

  it("switches on click", async () => {
    const w = make();
    await w.find("#home-tab-leaderboard").trigger("click");
    expect(visible(w, "leaderboard")).toBe(true);
    expect(visible(w, "patches")).toBe(false);
    expect(w.find("#home-tab-leaderboard").attributes("tabindex")).toBe("0");
    expect(w.find("#home-tab-patches").attributes("tabindex")).toBe("-1");
    w.unmount();
  });

  it("moves with arrow keys and wraps around", async () => {
    const w = make();
    await w.find("#home-tab-patches").trigger("keydown", { key: "ArrowRight" });
    expect(visible(w, "leaderboard")).toBe(true);
    expect(document.activeElement?.id).toBe("home-tab-leaderboard");
    await w.find("#home-tab-leaderboard").trigger("keydown", { key: "ArrowRight" });
    expect(visible(w, "patches")).toBe(true);
    await w.find("#home-tab-patches").trigger("keydown", { key: "ArrowLeft" });
    expect(visible(w, "leaderboard")).toBe(true);
    w.unmount();
  });

  it("links tabs and panels for screen readers", () => {
    const w = make();
    expect(w.find("[role=tablist]").exists()).toBe(true);
    expect(w.find("#home-tab-patches").attributes("aria-controls")).toBe("home-panel-patches");
    expect(w.find("#home-panel-patches").attributes("aria-labelledby")).toBe("home-tab-patches");
    w.unmount();
  });

  it("renders every panel on the server, so both are in the page", async () => {
    const html = await renderToString(createSSRApp({ render: () => h(Tabs, { tabs, name: "home" }, slots) }));
    expect(html).toContain("patch list");
    expect(html).toContain("board");
  });
});
