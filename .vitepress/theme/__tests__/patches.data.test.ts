import { describe, it, expect, vi, afterEach } from "vitest";
import loader from "../patches.data";

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("patches loader", () => {
  it("returns an empty list when the wiki is unreachable", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    const data = await loader.load([]);
    expect(data.patches).toEqual([]);
    expect(data.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("returns an empty list on an API error response", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(() => json({ error: { code: "x", info: "boom" } })));
    expect((await loader.load([])).patches).toEqual([]);
  });

  it("keeps versions with wiki links when official links fail", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    const fetch = vi
      .fn()
      .mockImplementationOnce(() =>
        json({ cargoquery: [{ title: { version: "0.5.5f", "release date": "2026-11-05 00:00:00" } }] }),
      )
      .mockImplementationOnce(() => Promise.resolve(new Response("", { status: 503 })));
    vi.stubGlobal("fetch", fetch);

    const { patches } = await loader.load([]);
    expect(patches).toHaveLength(1);
    expect(patches[0].notesUrl).toBeNull();
    expect(patches[0].wikiUrl).toBe("https://www.poe2wiki.net/wiki/Version_0.5.5f");
  });

  it("maps official links from version page citations", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const fetch = vi
      .fn()
      .mockImplementationOnce(() =>
        json({ cargoquery: [{ title: { version: "0.5.5f", "release date": "2026-11-05 00:00:00" } }] }),
      )
      .mockImplementationOnce(() =>
        json({
          query: {
            pages: [
              {
                title: "Version 0.5.5f",
                revisions: [
                  {
                    slots: {
                      main: {
                        content:
                          '<ref name="Patch Notes">{{cite web\n| url = https://www.pathofexile.com/forum/view-thread/4012719\n}}</ref>',
                      },
                    },
                  },
                ],
              },
            ],
          },
        }),
      );
    vi.stubGlobal("fetch", fetch);

    const { patches } = await loader.load([]);
    expect(patches[0].notesUrl).toBe("https://www.pathofexile.com/forum/view-thread/4012719");
  });
});
