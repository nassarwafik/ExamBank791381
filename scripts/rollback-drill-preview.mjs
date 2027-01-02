#!/usr/bin/env node
// RB1 (OP-14) — the web rollback drill's build reader (docs/operations-web-rollback.md §7). It says WHICH BUILD a pull request preview
// environment serves, so the drill can record X → Y → X. READ-ONLY and PREVIEW-ONLY:
//   - four GET requests for public static files (`/`, `/lab.html`, `/offline-lab.json`, `/rollback-drill.txt`), never `/api/`, never a login,
//     never a write, never a redirect followed;
//   - the production Static Web App, the host in PRODUCTION_BASE_URL and every host that is not a pull request preview of this app are
//     REFUSED before any request (exit 2). `localhost` / `127.0.0.1` are allowed for a local `vite preview` rehearsal only.
// The fingerprint uses what the build already publishes: the content-hashed entry files named by index.html, the hash of index.html
// and of the offline lab page (lab.html, the build's second entry), of the offline lab pack list, and the drill marker file (absent
// outside the drill). Nothing secret exists in any of them.
// Two ids come from it (FU2):
//   - appBuildId: the entry files, index.html, lab.html and the marker — the app's two pages. The offline lab pack list is LEFT OUT: the C# lab is
//     rebuilt on every deploy with the newest .NET patch, so `offline-lab.json` changes even when the app did not (the RB1 drill's X
//     never matched again on the full id for that reason alone).
//   - buildId: all of it, the offline lab pack list included (the strict id; whatever changes appBuildId changes it too).
// `--expect <id>` compares with appBuildId; `--expect-full <id>` with buildId. Both ids are 16 hex characters, so the tool never guesses
// which one it was given: the flag names it, the output says which id was compared, and the two flags cannot be combined.
//
// Usage:
//   node scripts/rollback-drill-preview.mjs --url https://<app>-<PR>.<region>.<n>.azurestaticapps.net [--expect <appBuildId> | --expect-full <buildId>] [--json]
//   node scripts/rollback-drill-preview.mjs --dist dist [--expect <appBuildId> | --expect-full <buildId>] [--json]   (a local build folder, no network)
// Exit: 0 read (and equal to the expected id when one is given), 1 differs from it, 2 target refused, 3 usage or read error.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_PRODUCTION_BASE_URL } from "./production-health-check.mjs";

export const DRILL_PATHS = Object.freeze({ index: "/", labPage: "/lab.html", offlineLab: "/offline-lab.json", marker: "/rollback-drill.txt" });
export const LAB_PAGE_FILE = "lab.html";
export const MARKER_FILE = "rollback-drill.txt";
const TIMEOUT_MS = 15000;
const MAX_MARKER_CHARS = 200;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

export class DrillRefused extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** The production app's first host label, e.g. `white-grass-0ce642c10`; a PR preview is `<label>-<PR>.<region>.<n>.azurestaticapps.net`. */
export function productionHost(base = DEFAULT_PRODUCTION_BASE_URL) { return new URL(base).hostname.toLowerCase(); }

export function previewHostPattern(base = DEFAULT_PRODUCTION_BASE_URL) {
  const host = productionHost(base);
  const m = /^([a-z0-9-]+)\.(\d+)\.azurestaticapps\.net$/.exec(host);
  if (!m) throw new Error("the production host is not a Static Web App default host: " + host);
  return new RegExp("^" + m[1].replace(/-/g, "\\-") + "-\\d+\\.[a-z][a-z0-9]*\\.\\d+\\.azurestaticapps\\.net$");
}

/** PURE: the deny-list (production default host + PRODUCTION_BASE_URL's host + extra hosts given). */
export function deniedHosts({ env = {}, extra = [] } = {}) {
  const out = new Set([productionHost()]);
  for (const raw of [env.PRODUCTION_BASE_URL, ...extra]) {
    if (!raw) continue;
    try { out.add(new URL(/^[a-z]+:\/\//i.test(raw) ? raw : "https://" + raw).hostname.toLowerCase()); } catch { /* not a URL: nothing to deny */ }
  }
  return out;
}

/** PURE: the origin to read, or a DrillRefused. Production and anything that is not a PR preview of this app are refused. */
export function checkTarget(raw, { env = {}, extraDenied = [] } = {}) {
  let u;
  try { u = new URL(String(raw || "").trim()); } catch { throw new DrillRefused("BAD_URL", "not a URL: " + raw); }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (u.username || u.password) throw new DrillRefused("BAD_URL", "a URL with credentials is refused");
  if (deniedHosts({ env, extra: extraDenied }).has(host)) throw new DrillRefused("PRODUCTION_REFUSED", "refused: " + host + " is production; the drill runs on a pull request preview only");
  if (LOCAL_HOSTS.has(host)) {
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new DrillRefused("BAD_URL", "http or https only");
    return u.origin;
  }
  if (u.protocol !== "https:") throw new DrillRefused("BAD_URL", "a preview URL must be https");
  if (!previewHostPattern().test(host)) throw new DrillRefused("NOT_A_PREVIEW", "refused: " + host + " is not a pull request preview of this app (expected " + productionHost().split(".")[0] + "-<PR>.<region>.<n>.azurestaticapps.net)");
  return u.origin;
}

const sha256 = text => createHash("sha256").update(text).digest("hex");

/** PURE: the content-hashed entry files index.html names (`/assets/…`), sorted. */
export function entryAssets(html) {
  const out = new Set();
  for (const m of String(html || "").matchAll(/\b(?:src|href)="(\/assets\/[^"?#]+)"/g)) out.add(m[1]);
  return [...out].sort();
}

/** PURE: the marker text as it may be printed (control and direction characters removed, bounded). */
export function cleanMarker(text) {
  if (text == null) return null;
  // eslint-disable-next-line no-control-regex
  return String(text).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, MAX_MARKER_CHARS);
}

/** PURE: is this the offline lab page (the app shell whose module entry is `/assets/lab-….js`)? */
export function isLabPage(html) {
  return typeof html === "string" && /<div id="root"><\/div>/.test(html) && entryAssets(html).some(a => /^\/assets\/lab-[0-9a-z_-]+\.js$/i.test(a));
}

/** PURE: the build fingerprint from the four public files (null = absent). appBuildId holds the entry files, index.html, lab.html and
 *  the marker, and leaves the offline lab pack list out; buildId holds all of that AND the pack list, so whatever changes appBuildId
 *  also changes buildId (--expect-full is never weaker than --expect). Review Fix 1 (L-1) added lab.html to both: a buildId recorded
 *  before it is not comparable (read X again). A lab.html that is present must be the lab page: anything else is refused, never hashed. */
export function fingerprint({ indexHtml, labHtml = null, offlineLab, marker }) {
  if (typeof indexHtml !== "string" || !/<div id="root"><\/div>/.test(indexHtml)) throw new Error("index.html is not the app shell");
  const assets = entryAssets(indexHtml);
  if (!assets.length) throw new Error("index.html names no /assets/ entry file");
  if (labHtml != null && !isLabPage(labHtml)) throw new Error("lab.html is not the offline lab page");
  const app = {
    entryAssets: assets,
    indexSha256: sha256(indexHtml),
    labSha256: labHtml == null ? null : sha256(labHtml),
    markerSha256: marker == null ? null : sha256(marker)
  };
  const offlineLabSha256 = offlineLab == null ? null : sha256(offlineLab);
  const appBuildId = sha256(JSON.stringify({ app })).slice(0, 16);
  const buildId = sha256(JSON.stringify({ app, offlineLabSha256 })).slice(0, 16);
  return { appBuildId, buildId, ...app, offlineLabSha256, marker: cleanMarker(marker) };
}

/** PURE: which id an expectation names and whether the build has it. `expect` is { kind: "app" | "full", id } or null. */
export function compare(fp, expect) {
  if (!expect) return null;
  const live = expect.kind === "full" ? fp.buildId : fp.appBuildId;
  return { kind: expect.kind, idName: expect.kind === "full" ? "buildId" : "appBuildId", expected: expect.id, live, match: live === expect.id };
}

async function get(origin, pathname, fetchImpl) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetchImpl(origin + pathname, { method: "GET", redirect: "error", signal: ctrl.signal, headers: { "Cache-Control": "no-cache", "User-Agent": "tadris-rollback-drill/1" } });
    const text = await r.text();
    return { status: r.status, text };
  } finally { clearTimeout(t); }
}

const looksLikeHtml = text => /^\s*<(!doctype|html)/i.test(text);

/** Read the build a preview serves. `origin` must come from checkTarget. */
export async function readLiveBuild(origin, { fetchImpl = fetch } = {}) {
  const index = await get(origin, DRILL_PATHS.index, fetchImpl);
  if (index.status !== 200) throw new Error("GET / answered " + index.status);
  // Review Fix 1 (L-1): the lab page is part of the app id. 404 = absent (a build from before the lab page; reported as absent, and
  // absent never equals present); any other status is a read error (exit 3), never a comparison; a 200 that is not the lab page is
  // refused by fingerprint().
  const labPage = await get(origin, DRILL_PATHS.labPage, fetchImpl);
  if (labPage.status !== 200 && labPage.status !== 404) throw new Error("GET /lab.html answered " + labPage.status);
  const lab = await get(origin, DRILL_PATHS.offlineLab, fetchImpl);
  const marker = await get(origin, DRILL_PATHS.marker, fetchImpl);
  return fingerprint({
    indexHtml: index.text,
    labHtml: labPage.status === 200 ? labPage.text : null,
    offlineLab: lab.status === 200 && !looksLikeHtml(lab.text) ? lab.text : null,
    marker: marker.status === 200 && !looksLikeHtml(marker.text) ? marker.text : null
  });
}

/** Read the build in a local folder (a `npm run build` output). */
export function readLocalBuild(dir) {
  const read = name => { const p = path.join(dir, name); return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null; };
  const indexHtml = read("index.html");
  if (indexHtml == null) throw new Error("no index.html in " + dir);
  return fingerprint({ indexHtml, labHtml: read(LAB_PAGE_FILE), offlineLab: read("offline-lab.json"), marker: read(MARKER_FILE) });
}

export function parseArgs(argv) {
  const out = { json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") out.json = true;
    else if (a === "--url" || a === "--dist" || a === "--expect" || a === "--expect-full") {
      const v = argv[++i];
      if (v === undefined) throw new Error(a + " needs a value");
      const key = a === "--expect-full" ? "expectFull" : a.slice(2);
      if (out[key] !== undefined) throw new Error(a + " is given twice");
      out[key] = v;
    }
    else throw new Error("unknown argument " + a);
  }
  if (!!out.url === !!out.dist) throw new Error("give exactly one of --url or --dist");
  if (out.expect !== undefined && out.expectFull !== undefined) throw new Error("give at most one of --expect (appBuildId) or --expect-full (buildId)");
  if (out.expect !== undefined && !/^[0-9a-f]{16}$/.test(out.expect)) throw new Error("--expect is a 16-character appBuildId");
  if (out.expectFull !== undefined && !/^[0-9a-f]{16}$/.test(out.expectFull)) throw new Error("--expect-full is a 16-character buildId");
  out.expected = out.expect !== undefined ? { kind: "app", id: out.expect } : out.expectFull !== undefined ? { kind: "full", id: out.expectFull } : null;
  return out;
}

export function render(fp, source, expected) {
  const lines = [
    "Web rollback drill — " + source,
    "appBuildId:     " + fp.appBuildId,
    "buildId:        " + fp.buildId,
    "                (appBuildId: entry assets, index.html, lab.html and marker; buildId: the same plus offline-lab)",
    "entry assets:   " + fp.entryAssets.join(", "),
    "index.html:     sha256 " + fp.indexSha256,
    "lab.html:       " + (fp.labSha256 ? "sha256 " + fp.labSha256 : "absent"),
    "offline-lab:    " + (fp.offlineLabSha256 ? "sha256 " + fp.offlineLabSha256 : "absent"),
    "drill marker:   " + (fp.marker == null ? "absent" : JSON.stringify(fp.marker))
  ];
  const c = compare(fp, expected);
  if (c) {
    const what = c.kind === "full" ? "the full buildId (offline-lab included; --expect-full)" : "the appBuildId (offline-lab left out; --expect)";
    lines.push(c.match ? "MATCH: " + c.idName + " " + c.expected + " is live — compared " + what : "DIFFERS: expected " + c.idName + " " + c.expected + ", live " + c.live + " — compared " + what);
  }
  return lines.join("\n");
}

/** The CLI, with every effect injected (tests pass a fake fetch and capture the output). Returns the exit code. */
export async function main(argv, { env = process.env, fetchImpl = fetch, out = s => console.log(s), err = s => console.error(s) } = {}) {
  let args;
  try { args = parseArgs(argv); } catch (e) { err("usage: " + e.message); return 3; }
  let fp, source;
  if (args.url) {
    let origin;
    try { origin = checkTarget(args.url, { env }); } catch (e) { if (e instanceof DrillRefused) { err(e.message); return 2; } throw e; }
    try { fp = await readLiveBuild(origin, { fetchImpl }); } catch (e) { err("read failed: " + (e && e.name === "AbortError" ? "timeout" : e.message)); return 3; }
    source = origin;
  } else {
    try { fp = readLocalBuild(args.dist); } catch (e) { err("read failed: " + e.message); return 3; }
    source = "local folder " + args.dist;
  }
  const c = compare(fp, args.expected);
  out(args.json ? JSON.stringify({ source, ...fp, expected: c ? c.expected : null, compared: c ? c.idName : null, match: c ? c.match : null }, null, 2) : render(fp, source, args.expected));
  return c && !c.match ? 1 : 0;
}

// Run directly? Both sides are real file-system paths (a folder with a space, Arabic letters or a symlink compares equal), and a run that
// cannot confirm it was invoked never ends as a silent exit 0 — with --expect or --expect-full, 0 means MATCH (Review Fix 1, M-1).
const SELF = fileURLToPath(import.meta.url);
export function invokedDirectly(argv1, self = SELF) {
  if (!argv1) return false;
  try { return fs.realpathSync(path.resolve(argv1)) === fs.realpathSync(self); } catch { return false; }
}

if (invokedDirectly(process.argv[1])) {
  main(process.argv.slice(2)).then(
    code => process.exit(code),
    e => { console.error("rollback-drill-preview: failed: " + (e && e.message)); process.exit(3); }
  );
} else if (process.argv[1] && path.basename(process.argv[1]).startsWith("rollback-drill-preview")) {
  console.error("rollback-drill-preview: could not confirm it was run directly (" + process.argv[1] + "); nothing was read");
  process.exitCode = 3;
}
