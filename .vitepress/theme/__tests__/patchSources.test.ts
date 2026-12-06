import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchSteamNews, fetchWikiSnapshot } from "../patchSources";

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchWikiSnapshot", () => {
  it("combines the version list with official links from each page's citation", async () => {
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

    expect(await fetchWikiSnapshot("2026-12-05")).toEqual({
      fetchedAt: "2026-12-05",
      versions: [{ version: "0.5.5f", releaseDate: "2026-11-05 00:00:00" }],
      notesUrls: { "0.5.5f": "https://www.pathofexile.com/forum/view-thread/4012719" },
    });
    expect(String(fetch.mock.calls[1][0])).toContain("titles=Version+0.5.5f");
  });

  it("throws when the wiki blocks the request or errors", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({}, 403)));
    await expect(fetchWikiSnapshot("2026-12-05")).rejects.toThrow("HTTP 403 for cargoquery");

    vi.stubGlobal("fetch", vi.fn(() => json({ error: { code: "x", info: "boom" } })));
    await expect(fetchWikiSnapshot("2026-12-05")).rejects.toThrow("x: boom");

    vi.stubGlobal("fetch", vi.fn(() => json({ cargoquery: [] })));
    await expect(fetchWikiSnapshot("2026-12-05")).rejects.toThrow("no versions");
  });

  it("batches page lookups 50 at a time", async () => {
    const versions = Array.from({ length: 64 }, (_, i) => ({ title: { version: `0.1.${i}`, "release date": "2025-01-01" } }));
    const fetch = vi
      .fn()
      .mockImplementationOnce(() => json({ cargoquery: versions }))
      .mockImplementation(() => json({ query: { pages: [] } }));
    vi.stubGlobal("fetch", fetch);
    await fetchWikiSnapshot("2026-12-05");
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});

describe("fetchSteamNews", () => {
  it("returns the news items", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ appnews: { newsitems: [{ gid: "1", title: "t", date: 0, contents: "" }] } })));
    expect(await fetchSteamNews()).toHaveLength(1);
  });

  it("throws on an HTTP error", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({}, 500)));
    await expect(fetchSteamNews()).rejects.toThrow("HTTP 500");
  });
});
