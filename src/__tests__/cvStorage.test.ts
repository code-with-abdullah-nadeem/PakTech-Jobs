import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cloudinary } from "@/lib/cloudinary";
import { isCvName, openCv, secureOldCvs } from "@/lib/cvStorage";

const ID = "cvs/cmabc123/cmabc123_cmjob456_1766400000";

beforeEach(() => { cloudinary.config({ cloud_name: "demo", api_key: "k", api_secret: "s" }); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("openCv", () => {
  it("uses signed URLs and finds both old public and new private files", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string) => { urls.push(u); return new Response("x", { status: u.includes("/raw/authenticated/") ? 200 : 404 }); }));
    expect((await openCv(ID)).status).toBe(200);
    expect(urls[0]).toMatch(/^https:\/\/.*\/raw\/upload\/s--[\w-]+--\//);
    expect(urls[1]).toMatch(/^https:\/\/.*\/raw\/authenticated\/s--[\w-]+--\//);
  });
});

describe("secureOldCvs", () => {
  it("moves only CVs, over every page, and survives a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const bad = ID.replace("1766400000", "1766400001");
    vi.spyOn(cloudinary.api, "resources")
      .mockResolvedValueOnce({ resources: [{ public_id: ID }, { public_id: "site/font.woff2" }], next_cursor: "n" } as never)
      .mockResolvedValueOnce({ resources: [{ public_id: bad }] } as never);
    const rename = vi.spyOn(cloudinary.uploader, "rename").mockImplementation((async (id: string) => {
      if (id === bad) throw new Error("nope");
      return {};
    }) as never);
    expect(await secureOldCvs(Date.now() + 10_000)).toEqual({ moved: 1, failed: 1, done: false });
    expect(rename).toHaveBeenCalledWith(ID, ID, expect.objectContaining({ type: "upload", to_type: "authenticated", invalidate: true, resource_type: "raw" }));
    expect(rename).toHaveBeenCalledTimes(2);
  });
  it("recognises CV names", () => {
    expect(isCvName(ID.split("/").pop()!)).toBe(true);
    expect(isCvName("logo_final_v2.png")).toBe(false);
  });
});
