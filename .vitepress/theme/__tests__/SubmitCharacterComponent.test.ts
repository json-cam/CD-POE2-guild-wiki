import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { renderToString } from "vue/server-renderer";
import { createSSRApp, h } from "vue";
import SubmitCharacter from "../components/SubmitCharacter.vue";

// The OCR engine isn't run in tests; it returns real Tesseract output for a sample card
vi.mock("../cardOcr", () => ({
  readCardText: vi.fn(async () => "TheHoundHunter 4\nLevel 39 Spirit Walker\nForbidden Rites\n"),
}));

beforeEach(() => {
  globalThis.URL.createObjectURL = vi.fn(() => "blob:preview");
  globalThis.URL.revokeObjectURL = vi.fn();
});

const field = (w: ReturnType<typeof mount>, label: string) =>
  w.findAll(".fields label").find((l) => l.text().startsWith(label))!;

async function upload(w: ReturnType<typeof mount>) {
  const input = w.find('input[type="file"]');
  const file = new File(["x"], "card.png", { type: "image/png" });
  Object.defineProperty(input.element, "files", { value: [file] });
  await input.trigger("change");
  // OCR is loaded with a dynamic import, so wait for reading to finish
  await vi.waitFor(() => expect(w.find(".status.ok, .status.err").exists()).toBe(true));
  await flushPromises();
}

describe("SubmitCharacter", () => {
  it("fills fields from the screenshot and highlights them", async () => {
    const w = mount(SubmitCharacter);
    await upload(w);

    expect((field(w, "Character").find("input").element as HTMLInputElement).value).toBe("TheHoundHunter");
    expect((field(w, "Level").find("input").element as HTMLInputElement).value).toBe("39");
    expect((field(w, "Class").find("select").element as HTMLSelectElement).value).toBe("Huntress");
    expect((field(w, "Ascendancy").find("select").element as HTMLSelectElement).value).toBe("Spirit Walker");
    expect((field(w, "League").find("input").element as HTMLInputElement).value).toBe("Forbidden Rites");
    expect(field(w, "Character").classes()).toContain("read");
    expect(field(w, "Player").classes()).not.toContain("read");
    expect(w.find(".status.ok").exists()).toBe(true);
  });

  it("never fills league type from the screenshot; the member must choose it", async () => {
    const w = mount(SubmitCharacter);
    await upload(w);
    await field(w, "Player").find("input").setValue("Hexfist");

    expect((field(w, "League type").find("select").element as HTMLSelectElement).value).toBe("");
    expect(w.find(".missing").text()).toBe("Still needed: League type");
    expect(w.find("button.primary").attributes("disabled")).toBeDefined();

    await field(w, "League type").find("select").setValue("hardcore");
    expect(w.find(".missing").exists()).toBe(false);
    expect(w.find("button.primary").attributes("disabled")).toBeUndefined();
  });

  it("opens the pre-filled GitHub issue", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const w = mount(SubmitCharacter);
    await upload(w);
    await field(w, "Player").find("input").setValue("Hexfist");
    await field(w, "League type").find("select").setValue("ssf");
    await w.find("button.link").trigger("click");

    const url = new URL(open.mock.calls[0][0] as string);
    expect(url.searchParams.get("mode")).toBe("SSF");
    expect(url.searchParams.get("league")).toBe("Forbidden Rites");
    open.mockRestore();
  });

  it("submits the form and screenshot to the site", async () => {
    const fetch = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetch);
    const w = mount(SubmitCharacter);
    await upload(w);
    await field(w, "Player").find("input").setValue("Hexfist");
    await field(w, "League type").find("select").setValue("hardcore");
    await w.find("button.primary").trigger("click");
    await vi.waitFor(() => expect(w.find(".status.ok[role=status]").exists()).toBe(true));

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/");
    const body = init.body as FormData;
    expect(body.get("form-name")).toBe("leaderboard");
    expect(body.get("character")).toBe("TheHoundHunter");
    expect(body.get("mode")).toBe("Hardcore");
    expect((body.get("screenshot") as File).name).toBe("card.png");
    expect(w.text()).toContain("Sent!");

    // Editing afterwards allows sending again
    await field(w, "Level").find("input").setValue(40);
    expect(w.text()).not.toContain("Sent!");
    vi.unstubAllGlobals();
  });

  it("explains a failed send and points to Discord", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 404 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const w = mount(SubmitCharacter);
    await upload(w);
    await field(w, "Player").find("input").setValue("Hexfist");
    await field(w, "League type").find("select").setValue("hardcore");
    await w.find("button.primary").trigger("click");
    await vi.waitFor(() => expect(w.find("[role=alert]").exists()).toBe(true));
    expect(w.find("[role=alert]").text()).toContain("404");
    expect(w.find("[role=alert]").text()).toContain("Copy for Discord");
    vi.unstubAllGlobals();
  });

  it("needs a screenshot to submit to the site", async () => {
    const w = mount(SubmitCharacter);
    await field(w, "Player").find("input").setValue("Hexfist");
    await field(w, "Character").find("input").setValue("TheHoundHunter");
    await field(w, "Class").find("select").setValue("Huntress");
    await field(w, "Level").find("input").setValue(39);
    await field(w, "League").find("input").setValue("Forbidden Rites");
    await field(w, "League type").find("select").setValue("hardcore");
    expect(w.find("button.primary").attributes("disabled")).toBeDefined();
    expect(w.find("button.link").attributes("disabled")).toBeUndefined();
    expect(w.text()).toContain("Add your screenshot to submit");
  });

  it("clears the ascendancy when the class changes to one without it", async () => {
    const w = mount(SubmitCharacter);
    await upload(w);
    await field(w, "Class").find("select").setValue("Witch");
    expect((field(w, "Ascendancy").find("select").element as HTMLSelectElement).value).toBe("");
    expect(field(w, "Ascendancy").findAll("option").map((o) => o.text())).toContain("Infernalist");
  });

  it("shows an error and keeps the form usable when OCR fails", async () => {
    const { readCardText } = await import("../cardOcr");
    vi.mocked(readCardText).mockRejectedValueOnce(new Error("no worker"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const w = mount(SubmitCharacter);
    await upload(w);
    expect(w.find(".status.err").exists()).toBe(true);
    expect(field(w, "Character").find("input").attributes("disabled")).toBeUndefined();
  });

  it("renders on the server", async () => {
    const html = await renderToString(createSSRApp({ render: () => h(SubmitCharacter) }));
    expect(html).toContain("League type");
    expect(html).toContain("Submit on GitHub");
  });
});
