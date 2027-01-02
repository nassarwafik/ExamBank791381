import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { checkTarget, DrillRefused, entryAssets, fingerprint, readLiveBuild, readLocalBuild, main, previewHostPattern, cleanMarker, DRILL_PATHS, parseArgs } from "./rollback-drill-preview.mjs";
import { DEFAULT_PRODUCTION_BASE_URL } from "./production-health-check.mjs";

// RB1 (OP-14) — the web rollback drill's build reader: preview only, production refused before any request, read-only GETs of public
// static files, and a fingerprint that tells X, Y and X-again apart. Every response here is synthetic; no test touches the network.

const repo = path.resolve(import.meta.dirname, "..");
const PREVIEW = "https://white-grass-0ce642c10-1234.centralus.7.azurestaticapps.net";
const HTML_X = '<!doctype html><html><head><script type="module" crossorigin src="/assets/index-aaaa1111.js"></script><link rel="stylesheet" crossorigin href="/assets/index-bbbb2222.css"></head><body><div id="root"></div></body></html>';
const LAB = '{"files":["/lab.html","/assets/lab-cccc3333.js"]}';
// The offline lab page: the build's second entry (Review Fix 1, L-1), the app shell whose module entry is /assets/lab-….js.
const LAB_HTML = '<!doctype html><html><head><script type="module" crossorigin src="/assets/lab-cccc3333.js"></script></head><body><div id="root"></div></body></html>';
const response = (status, text) => ({ status, text: async () => text, headers: new Headers() });

function site({ html = HTML_X, labPage = LAB_HTML, labPageStatus = null, lab = LAB, marker = null } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method, redirect: init.redirect });
    const p = new URL(url).pathname;
    if (p === "/") return response(200, html);
    if (p === "/lab.html") return labPageStatus ? response(labPageStatus, "<!doctype html>error") : labPage == null ? response(404, "<!doctype html>not found") : response(200, labPage);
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

describe("the app-only fingerprint (FU2): offline-lab.json left out of appBuildId, kept in the full buildId", () => {
  const LAB_REBUILT = LAB.replace("cccc3333", "eeee5555");   // the C# lab rebuilt with a newer .NET patch; the app untouched
  const io = f => { const out = [], err = []; return { out, err, opts: { env: {}, fetchImpl: f, out: s => out.push(s), err: s => err.push(s) } }; };
  it("appBuildId leaves offline-lab.json out: the same app with another (or no) lab list has the same appBuildId, another buildId", () => {
    const x = fingerprint({ indexHtml: HTML_X, offlineLab: LAB, marker: null });
    expect(x.appBuildId).toMatch(/^[0-9a-f]{16}$/);
    expect(x.appBuildId).not.toBe(x.buildId);
    for (const lab of [LAB_REBUILT, null]) {
      const other = fingerprint({ indexHtml: HTML_X, offlineLab: lab, marker: null });
      expect(other.appBuildId).toBe(x.appBuildId);
      expect(other.buildId).not.toBe(x.buildId);
    }
  });
  it("appBuildId changes with index.html, with an entry asset and with the marker", () => {
    const x = fingerprint({ indexHtml: HTML_X, offlineLab: LAB, marker: null });
    const changedIndex = HTML_X.replace("<body>", '<body data-x="1">');
    expect(entryAssets(changedIndex)).toEqual(x.entryAssets);                 // same entry files, only index.html's bytes differ
    expect(fingerprint({ indexHtml: changedIndex, offlineLab: LAB, marker: null }).appBuildId).not.toBe(x.appBuildId);
    expect(fingerprint({ indexHtml: HTML_X.replace("bbbb2222", "ffff6666"), offlineLab: LAB, marker: null }).appBuildId).not.toBe(x.appBuildId);
    expect(fingerprint({ indexHtml: HTML_X, offlineLab: LAB, marker: "RB1 drill Y" }).appBuildId).not.toBe(x.appBuildId);
  });
  it("the full buildId holds everything appBuildId holds plus offline-lab.json: whatever changes the app id changes the full id", () => {
    const x = fingerprint({ indexHtml: HTML_X, labHtml: LAB_HTML, offlineLab: LAB, marker: null });
    const app = { entryAssets: x.entryAssets, indexSha256: x.indexSha256, labSha256: x.labSha256, markerSha256: x.markerSha256 };
    expect(x.appBuildId).toBe(createHash("sha256").update(JSON.stringify({ app })).digest("hex").slice(0, 16));
    expect(x.buildId).toBe(createHash("sha256").update(JSON.stringify({ app, offlineLabSha256: x.offlineLabSha256 })).digest("hex").slice(0, 16));
    for (const other of [
      { indexHtml: HTML_X.replace("<body>", '<body data-x="1">'), labHtml: LAB_HTML, offlineLab: LAB, marker: null },
      { indexHtml: HTML_X, labHtml: LAB_HTML.replace("<body>", '<body data-x="1">'), offlineLab: LAB, marker: null },
      { indexHtml: HTML_X, labHtml: null, offlineLab: LAB, marker: null },
      { indexHtml: HTML_X, labHtml: LAB_HTML, offlineLab: LAB, marker: "RB1 drill Y" }
    ]) {
      const fp = fingerprint(other);
      expect(fp.appBuildId).not.toBe(x.appBuildId);
      expect(fp.buildId).not.toBe(x.buildId);
    }
  });

  it("appBuildId changes with the offline lab page (lab.html, the build's second entry): a changed lab.html DIFFERS under --expect", async () => {
    const x = fingerprint({ indexHtml: HTML_X, labHtml: LAB_HTML, offlineLab: LAB, marker: null });
    const labChanged = LAB_HTML.replace("lab-cccc3333", "lab-dddd4444");
    expect(fingerprint({ indexHtml: HTML_X, labHtml: labChanged, offlineLab: LAB, marker: null }).appBuildId).not.toBe(x.appBuildId);
    const r = io(site().fetchImpl);
    expect(await main(["--url", PREVIEW, "--json"], r.opts)).toBe(0);
    const id = JSON.parse(r.out.pop()).appBuildId;
    const d = io(site({ labPage: labChanged }).fetchImpl);
    expect(await main(["--url", PREVIEW, "--expect", id], d.opts)).toBe(1);
    expect(d.out.pop()).toMatch(/^DIFFERS: expected appBuildId /m);
  });

  it("/lab.html: 404 is reported absent and never equals present; another status or a page that is not the lab page is a read error (exit 3)", async () => {
    const r = io(site().fetchImpl);
    expect(await main(["--url", PREVIEW, "--json"], r.opts)).toBe(0);
    const x = JSON.parse(r.out.pop());
    expect(x.labSha256).toMatch(/^[0-9a-f]{64}$/);
    const gone = io(site({ labPage: null }).fetchImpl);
    expect(await main(["--url", PREVIEW, "--expect", x.appBuildId], gone.opts)).toBe(1);
    const text = gone.out.pop();
    expect(text).toMatch(/^lab\.html: +absent$/m);
    expect(text).toMatch(/^DIFFERS: /m);
    for (const s of [site({ labPageStatus: 500 }), site({ labPageStatus: 403 }), site({ labPage: HTML_X }), site({ labPage: "<!doctype html><html>fallback</html>" })]) {
      const e = io(s.fetchImpl);
      expect(await main(["--url", PREVIEW, "--expect", x.appBuildId], e.opts)).toBe(3);
      expect(e.out).toEqual([]);
      expect(e.err.join("\n")).toMatch(/read failed: (GET \/lab\.html answered (500|403)|lab\.html is not the offline lab page)/);
    }
    expect(() => fingerprint({ indexHtml: HTML_X, labHtml: HTML_X, offlineLab: LAB, marker: null })).toThrow(/lab\.html is not the offline lab page/);
  });

  async function readX() {
    const r = io(site().fetchImpl);
    expect(await main(["--url", PREVIEW, "--json"], r.opts)).toBe(0);
    return JSON.parse(r.out.pop());
  }
  it("--expect compares the appBuildId: the same app after the lab was rebuilt is a MATCH, and the output says which id was compared", async () => {
    const x = await readX();
    const r = io(site({ lab: LAB_REBUILT }).fetchImpl);
    expect(await main(["--url", PREVIEW, "--expect", x.appBuildId], r.opts)).toBe(0);
    const text = r.out.pop();
    expect(text).toMatch(/^MATCH: appBuildId [0-9a-f]{16} is live — compared the appBuildId \(offline-lab left out; --expect\)$/m);
    const j = io(site({ lab: LAB_REBUILT }).fetchImpl);
    expect(await main(["--url", PREVIEW, "--expect", x.appBuildId, "--json"], j.opts)).toBe(0);
    expect(JSON.parse(j.out.pop())).toMatchObject({ compared: "appBuildId", expected: x.appBuildId, match: true });
    expect([...r.err, ...j.err]).toEqual([]);
  });
  it("--expect-full compares the full buildId: the same app after the lab was rebuilt DIFFERS (exit 1); the unchanged build MATCHES", async () => {
    const x = await readX();
    const r = io(site({ lab: LAB_REBUILT }).fetchImpl);
    expect(await main(["--url", PREVIEW, "--expect-full", x.buildId], r.opts)).toBe(1);
    expect(r.out.pop()).toMatch(/^DIFFERS: expected buildId [0-9a-f]{16}, live [0-9a-f]{16} — compared the full buildId \(offline-lab included; --expect-full\)$/m);
    const j = io(site({ lab: LAB_REBUILT }).fetchImpl);
    expect(await main(["--url", PREVIEW, "--expect-full", x.buildId, "--json"], j.opts)).toBe(1);
    expect(JSON.parse(j.out.pop())).toMatchObject({ compared: "buildId", expected: x.buildId, match: false });
    const same = io(site().fetchImpl);
    expect(await main(["--url", PREVIEW, "--expect-full", x.buildId], same.opts)).toBe(0);
    expect(same.out.pop()).toMatch(/^MATCH: buildId /m);
  });
  it("--expect DIFFERS (exit 1) when index.html, an entry asset or the marker changed", async () => {
    const x = await readX();
    for (const s of [site({ html: HTML_X.replace("<body>", '<body data-x="1">') }), site({ html: HTML_X.replace("aaaa1111", "dddd4444") }), site({ marker: "RB1 drill Y" })]) {
      const r = io(s.fetchImpl);
      expect(await main(["--url", PREVIEW, "--expect", x.appBuildId], r.opts)).toBe(1);
      expect(r.out.pop()).toMatch(/^DIFFERS: expected appBuildId /m);
    }
  });
  it("a full buildId given to --expect is never a MATCH (the ids differ; the flag decides which is compared)", async () => {
    const x = await readX();
    const r = io(site().fetchImpl);
    expect(await main(["--url", PREVIEW, "--expect", x.buildId], r.opts)).toBe(1);
    expect(r.out.pop()).toMatch(/DIFFERS: expected appBuildId/);
  });
  it("usage: --expect and --expect-full together, twice, or a bad --expect-full exit 3 and read nothing", async () => {
    const { calls, fetchImpl } = site();
    const err = [];
    const opts = { env: {}, fetchImpl, out: () => {}, err: s => err.push(s) };
    const id = "0123456789abcdef";
    expect(await main(["--url", PREVIEW, "--expect", id, "--expect-full", id], opts)).toBe(3);
    expect(await main(["--url", PREVIEW, "--expect", id, "--expect", id], opts)).toBe(3);
    expect(await main(["--url", PREVIEW, "--expect-full", "nothex"], opts)).toBe(3);
    expect(await main(["--url", PREVIEW, "--expect-full"], opts)).toBe(3);
    expect(calls).toEqual([]);
    expect(err.every(e => e.startsWith("usage: "))).toBe(true);
    expect(parseArgs(["--dist", "d", "--expect-full", id]).expected).toEqual({ kind: "full", id });
    expect(parseArgs(["--dist", "d", "--expect", id]).expected).toEqual({ kind: "app", id });
    expect(parseArgs(["--dist", "d"]).expected).toBeNull();
  });
  it("production is still refused before any request with --expect-full (exit 2)", async () => {
    const { calls, fetchImpl } = site();
    expect(await main(["--url", DEFAULT_PRODUCTION_BASE_URL, "--expect-full", "0123456789abcdef"], { env: {}, fetchImpl, out: () => {}, err: () => {} })).toBe(2);
    expect(calls).toEqual([]);
  });
});

describe("reading a preview", () => {
  it("four GETs of public static files, never /api/, never a followed redirect", async () => {
    const { calls, fetchImpl } = site({ marker: "drill Y" });
    const fp = await readLiveBuild(PREVIEW, { fetchImpl });
    expect(fp.marker).toBe("drill Y");
    expect(calls.map(c => c.url)).toEqual([PREVIEW + "/", PREVIEW + "/lab.html", PREVIEW + "/offline-lab.json", PREVIEW + "/rollback-drill.txt"]);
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
    const x = JSON.parse(out.pop()).appBuildId;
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
  it("a local build folder gives the same ids as the preview serving the same files", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb1-"));
    try {
      fs.writeFileSync(path.join(dir, "index.html"), HTML_X);
      fs.writeFileSync(path.join(dir, "offline-lab.json"), LAB);
      fs.writeFileSync(path.join(dir, "lab.html"), LAB_HTML);
      const live = await readLiveBuild(PREVIEW, { fetchImpl: site().fetchImpl });
      expect(readLocalBuild(dir).buildId).toBe(live.buildId);
      expect(readLocalBuild(dir).appBuildId).toBe(live.appBuildId);
      // Review Fix 1 (L-1): a folder without lab.html reads it as absent (another app id); a lab.html that is not the lab page is refused.
      fs.rmSync(path.join(dir, "lab.html"));
      expect(readLocalBuild(dir).labSha256).toBeNull();
      expect(readLocalBuild(dir).appBuildId).not.toBe(live.appBuildId);
      fs.writeFileSync(path.join(dir, "lab.html"), HTML_X);
      expect(() => readLocalBuild(dir)).toThrow(/lab\.html is not the offline lab page/);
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
    fs.writeFileSync(path.join(dist, "lab.html"), LAB_HTML);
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
      expect(ok.stdout).toMatch(/^appBuildId: +[0-9a-f]{16}$/m);
      const id = /^appBuildId: +([0-9a-f]{16})$/m.exec(ok.stdout)[1];
      const fullId = /^buildId: +([0-9a-f]{16})$/m.exec(ok.stdout)[1];
      const match = run([script, "--dist", dist, "--expect", id]);
      expect([match.status, /MATCH/.test(match.stdout)]).toEqual([0, true]);
      const differs = run([script, "--dist", dist, "--expect", "0123456789abcdef"]);
      expect([differs.status, /DIFFERS/.test(differs.stdout)]).toEqual([1, true]);
      const fullMatch = run([script, "--dist", dist, "--expect-full", fullId]);
      expect([fullMatch.status, /MATCH: buildId/.test(fullMatch.stdout)]).toEqual([0, true]);
      // FU2: the C# lab rebuilt, the app untouched — the app id still MATCHES, the full id DIFFERS.
      fs.writeFileSync(path.join(dist, "offline-lab.json"), LAB.replace("cccc3333", "eeee5555"));
      const appAfterLab = run([script, "--dist", dist, "--expect", id]);
      expect([appAfterLab.status, /MATCH: appBuildId/.test(appAfterLab.stdout)]).toEqual([0, true]);
      const fullAfterLab = run([script, "--dist", dist, "--expect-full", fullId]);
      expect([fullAfterLab.status, /DIFFERS: expected buildId/.test(fullAfterLab.stdout)]).toEqual([1, true]);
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
