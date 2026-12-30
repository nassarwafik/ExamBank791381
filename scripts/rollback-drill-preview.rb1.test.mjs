import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { checkTarget, DrillRefused, entryAssets, fingerprint, readLiveBuild, readLocalBuild, main, previewHostPattern, cleanMarker, DRILL_PATHS } from "./rollback-drill-preview.mjs";
import { DEFAULT_PRODUCTION_BASE_URL } from "./production-health-check.mjs";

// RB1 (OP-14) — the web rollback drill's build reader: preview only, production refused before any request, read-only GETs of public
// static files, and a fingerprint that tells X, Y and X-again apart. Every response here is synthetic; no test touches the network.

const repo = path.resolve(import.meta.dirname, "..");
const PREVIEW = "https://white-grass-0ce642c10-1234.centralus.7.azurestaticapps.net";
const HTML_X = '<!doctype html><html><head><script type="module" crossorigin src="/assets/index-aaaa1111.js"></script><link rel="stylesheet" crossorigin href="/assets/index-bbbb2222.css"></head><body><div id="root"></div></body></html>';
const LAB = '{"files":["/lab.html","/assets/lab-cccc3333.js"]}';
const response = (status, text) => ({ status, text: async () => text, headers: new Headers() });

function site({ html = HTML_X, lab = LAB, marker = null } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method, redirect: init.redirect });
    const p = new URL(url).pathname;
    if (p === "/") return response(200, html);
    if (p === "/offline-lab.json") return lab == null ? response(404, "<!doctype html>not found") : response(200, lab);
    if (p === "/rollback-drill.txt") return marker == null ? response(404, "<!doctype html>not found") : response(200, marker);
    return response(500, "unexpected");
  };
  return { calls, fetchImpl };
}

describe("the target: a pull request preview of this app, never production", () => {
  it("accepts a PR preview host and local rehearsal hosts", () => {
    expect(checkTarget(PREVIEW + "/some/page?x=1")).toBe(PREVIEW);
    expect(checkTarget("http://localhost:4173")).toBe("http://localhost:4173");
    expect(checkTarget("http://127.0.0.1:4173/")).toBe("http://127.0.0.1:4173");
  });
  it("refuses the production host, in any spelling, before anything is read", () => {
    for (const u of [DEFAULT_PRODUCTION_BASE_URL, DEFAULT_PRODUCTION_BASE_URL + "/", "https://WHITE-GRASS-0CE642C10.7.azurestaticapps.net", "https://white-grass-0ce642c10.7.azurestaticapps.net./"]) {
      expect(() => checkTarget(u), u).toThrow(DrillRefused);
      try { checkTarget(u); } catch (e) { expect(e.code).toBe("PRODUCTION_REFUSED"); }
    }
  });
  it("refuses the host named by PRODUCTION_BASE_URL (a custom production domain), even a local one", () => {
    expect(() => checkTarget("https://tadris.example.org", { env: { PRODUCTION_BASE_URL: "https://tadris.example.org" } })).toThrow(/production/);
    expect(() => checkTarget("http://localhost:4173", { env: { PRODUCTION_BASE_URL: "http://localhost:9999" } })).toThrow(/production/);
  });
  it("refuses every host that is not a PR preview of this app, http previews and URLs with credentials", () => {
    for (const u of ["https://example.org", "https://white-grass-0ce642c10.centralus.7.azurestaticapps.net", "https://other-app-12.centralus.7.azurestaticapps.net", "https://white-grass-0ce642c10-12.centralus.7.azurestaticapps.net.evil.example", "https://evil-white-grass-0ce642c10-12.centralus.7.azurestaticapps.net", "https://xwhite-grass-0ce642c10-12.centralus.7.azurestaticapps.net", "http://white-grass-0ce642c10-12.centralus.7.azurestaticapps.net", "https://u:p@white-grass-0ce642c10-12.centralus.7.azurestaticapps.net", "not a url"]) {
      expect(() => checkTarget(u), u).toThrow(DrillRefused);
    }
    expect(previewHostPattern().test("white-grass-0ce642c10.7.azurestaticapps.net")).toBe(false);
    // Review Fix 1 (L-1): the pattern is anchored at both ends; another tenant's app whose name ENDS with this app's label is refused.
    expect(previewHostPattern().source.startsWith("^")).toBe(true);
    expect(previewHostPattern().test("evil-white-grass-0ce642c10-12.centralus.7.azurestaticapps.net")).toBe(false);
  });
  it("the production host is the one the production deploy workflow is named after", () => {
    const label = new URL(DEFAULT_PRODUCTION_BASE_URL).hostname.split(".")[0];
    expect(fs.existsSync(path.join(repo, ".github/workflows/azure-static-web-apps-" + label + ".yml"))).toBe(true);
  });
});

describe("the fingerprint", () => {
  it("names the content-hashed entry files and changes with the marker, then returns to the same id without it", () => {
    expect(entryAssets(HTML_X)).toEqual(["/assets/index-aaaa1111.js", "/assets/index-bbbb2222.css"].sort());
    const x = fingerprint({ indexHtml: HTML_X, offlineLab: LAB, marker: null });
    const y = fingerprint({ indexHtml: HTML_X, offlineLab: LAB, marker: "RB1 drill marker Y\n" });
    const xAgain = fingerprint({ indexHtml: HTML_X, offlineLab: LAB, marker: null });
    expect(x.buildId).toMatch(/^[0-9a-f]{16}$/);
    expect(y.buildId).not.toBe(x.buildId);
    expect(xAgain).toEqual(x);
    expect(y.marker).toBe("RB1 drill marker Y");
    expect(fingerprint({ indexHtml: HTML_X.replace("aaaa1111", "dddd4444"), offlineLab: LAB, marker: null }).buildId).not.toBe(x.buildId);
    // Review Fix 1 (L-1): only the offline lab pack list changes (e.g. the C# lab rebuilt with a newer .NET patch) → another build.
    const labOnly = fingerprint({ indexHtml: HTML_X, offlineLab: LAB.replace("cccc3333", "eeee5555"), marker: null });
    expect(labOnly.buildId).not.toBe(x.buildId);
    expect(labOnly.offlineLabSha256).not.toBe(x.offlineLabSha256);
    expect(fingerprint({ indexHtml: HTML_X, offlineLab: null, marker: null }).buildId).not.toBe(x.buildId);
  });
  it("refuses a page that is not the app shell or names no entry file", () => {
    expect(() => fingerprint({ indexHtml: "<html>maintenance</html>" })).toThrow(/app shell/);
    expect(() => fingerprint({ indexHtml: '<div id="root"></div>' })).toThrow(/entry/);
  });
  it("a marker cannot forge output lines: control and direction characters are removed and the length is bounded", () => {
    expect(cleanMarker("a\nMATCH: forged\u202e")).toBe("a MATCH: forged");
    expect(cleanMarker("x".repeat(500))).toHaveLength(200);
  });
});

describe("reading a preview", () => {
  it("three GETs of public static files, never /api/, never a followed redirect", async () => {
    const { calls, fetchImpl } = site({ marker: "drill Y" });
    const fp = await readLiveBuild(PREVIEW, { fetchImpl });
    expect(fp.marker).toBe("drill Y");
    expect(calls.map(c => c.url)).toEqual([PREVIEW + "/", PREVIEW + "/offline-lab.json", PREVIEW + "/rollback-drill.txt"]);
    expect(calls.every(c => c.method === "GET" && c.redirect === "error")).toBe(true);
    expect(Object.values(DRILL_PATHS).some(p => p.startsWith("/api"))).toBe(false);
  });
  it("an HTML fallback page for a missing file counts as absent", async () => {
    const { fetchImpl } = site();
    const fb = async (url, init) => new URL(url).pathname === "/rollback-drill.txt" ? response(200, "<!DOCTYPE html><html>fallback</html>") : fetchImpl(url, init);
    expect((await readLiveBuild(PREVIEW, { fetchImpl: fb })).markerSha256).toBeNull();
  });
  it("the drill X → Y → X through the CLI: match, differs, match", async () => {
    const out = [], err = [];
    const io = f => ({ env: {}, fetchImpl: f, out: s => out.push(s), err: s => err.push(s) });
    expect(await main(["--url", PREVIEW, "--json"], io(site().fetchImpl))).toBe(0);
    const x = JSON.parse(out.pop()).buildId;
    expect(await main(["--url", PREVIEW, "--expect", x], io(site({ marker: "RB1 drill Y" }).fetchImpl))).toBe(1);
    expect(out.pop()).toMatch(/DIFFERS/);
    expect(await main(["--url", PREVIEW, "--expect", x], io(site().fetchImpl))).toBe(0);
    expect(out.pop()).toMatch(/MATCH/);
    expect(err).toEqual([]);
  });
  it("production through the CLI: exit 2 and not one request", async () => {
    const { calls, fetchImpl } = site();
    const err = [];
    expect(await main(["--url", DEFAULT_PRODUCTION_BASE_URL], { env: {}, fetchImpl, out: () => {}, err: s => err.push(s) })).toBe(2);
    expect(calls).toEqual([]);
    expect(err.join("\n")).toMatch(/production/);
  });
  it("usage errors and a failed read exit 3", async () => {
    const quiet = { env: {}, fetchImpl: site().fetchImpl, out: () => {}, err: () => {} };
    expect(await main([], quiet)).toBe(3);
    expect(await main(["--url", PREVIEW, "--dist", "dist"], quiet)).toBe(3);
    expect(await main(["--url", PREVIEW, "--expect", "nothex"], quiet)).toBe(3);
    expect(await main(["--url", PREVIEW], { ...quiet, fetchImpl: async () => response(503, "down") })).toBe(3);
  });
  it("a local build folder gives the same id as the preview serving the same files", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb1-"));
    try {
      fs.writeFileSync(path.join(dir, "index.html"), HTML_X);
      fs.writeFileSync(path.join(dir, "offline-lab.json"), LAB);
      expect(readLocalBuild(dir).buildId).toBe((await readLiveBuild(PREVIEW, { fetchImpl: site().fetchImpl })).buildId);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});

describe("the script's shape", () => {
  it("reads no environment variable but PRODUCTION_BASE_URL (through main's env) and writes nothing", () => {
    const src = fs.readFileSync(path.join(repo, "scripts/rollback-drill-preview.mjs"), "utf8");
    expect(src).not.toMatch(/process\.env\.[A-Z_]+/);
    expect(src).not.toMatch(/writeFile|appendFile|unlink|rmSync|mkdir|method:\s*"(POST|PUT|PATCH|DELETE)"/);
  });
});

describe("run directly from any folder (Review Fix 1, M-1)", () => {
  // The CLI once compared a percent-encoded URL path with the raw argv path: from a folder with a space, Arabic letters or a symlink it
  // did nothing and exited 0 (a false MATCH with --expect). These runs copy the script to such folders and spawn it for real.
  const copyTo = root => {
    const dir = path.join(root, "مجلد تمرين التراجع", "scripts");
    fs.mkdirSync(dir, { recursive: true });
    for (const f of ["rollback-drill-preview.mjs", "production-health-check.mjs"]) fs.copyFileSync(path.join(repo, "scripts", f), path.join(dir, f));
    const dist = path.join(root, "بناء محلي", "dist");
    fs.mkdirSync(dist, { recursive: true });
    fs.writeFileSync(path.join(dist, "index.html"), HTML_X);
    fs.writeFileSync(path.join(dist, "offline-lab.json"), LAB);
    return { script: path.join(dir, "rollback-drill-preview.mjs"), dist };
  };
  const run = (args, opts = {}) => spawnSync(process.execPath, args, { encoding: "utf8", timeout: 30000, env: { PATH: process.env.PATH }, ...opts });

  it("from a folder whose name has a space and Arabic letters: it runs, prints its result and its exit code is real", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rb1 run "));
    try {
      const { script, dist } = copyTo(root);
      const ok = run([script, "--dist", dist]);
      expect(ok.status, ok.stderr).toBe(0);
      expect(ok.stdout).toMatch(/^buildId: +[0-9a-f]{16}$/m);
      const id = /^buildId: +([0-9a-f]{16})$/m.exec(ok.stdout)[1];
      const match = run([script, "--dist", dist, "--expect", id]);
      expect([match.status, /MATCH/.test(match.stdout)]).toEqual([0, true]);
      const differs = run([script, "--dist", dist, "--expect", "0123456789abcdef"]);
      expect([differs.status, /DIFFERS/.test(differs.stdout)]).toEqual([1, true]);
      const refused = run([script, "--url", DEFAULT_PRODUCTION_BASE_URL]);
      expect([refused.status, /production/.test(refused.stderr)]).toEqual([2, true]);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });

  it("through a symlinked folder: it runs", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rb1-link-"));
    try {
      const { script, dist } = copyTo(root);
      const link = path.join(root, "link to scripts");
      fs.symlinkSync(path.dirname(script), link, "dir");
      const r = run([path.join(link, "rollback-drill-preview.mjs"), "--dist", dist]);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout).toMatch(/^buildId: +[0-9a-f]{16}$/m);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });

  it("when it cannot confirm it was run directly, it says so and never exits 0", () => {
    // `node -e` puts the first extra argument in argv[1]: a path named like the tool that is not this file. The module is imported,
    // its entry check fails, and the run must end non-zero with a message, never as a silent success.
    const r = run(["--input-type=module", "-e", "await import(process.env.RB1_SCRIPT)", path.join(os.tmpdir(), "missing folder", "rollback-drill-preview.mjs"), "--dist", "x"], { env: { PATH: process.env.PATH, RB1_SCRIPT: new URL("file://" + path.join(repo, "scripts/rollback-drill-preview.mjs")).href } });
    expect(r.status).toBe(3);
    expect(r.stderr).toMatch(/could not confirm/);
  });
});
