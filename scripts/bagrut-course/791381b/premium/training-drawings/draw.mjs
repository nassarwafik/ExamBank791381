#!/usr/bin/env node
// BNET6 — draws the network drawings of «تدريب حسب النمط» (specs.mjs) as PNG images of the book, and writes images.json. Run it after a change of
// specs.mjs; needs Playwright's Chromium. An image is named by its sha256-16, like every image of the course; one no longer named is reported.
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DRAWINGS } from "./specs.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const OUT = fileURLToPath(new URL("../../../../../api/src/data/content-assets/learning/791381b/", import.meta.url)), MAP = fileURLToPath(new URL("images.json", import.meta.url));
const INK = "#1f2937", FILL = { pc: "#e5edf7", server: "#e5edf7", router: "#fde7c7", switch: "#d5efe3", hub: "#ece4f7", cloud: "#eef2f6" };
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const text = (x, y, s, { size = 22, bold = false, halo = false } = {}) => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" direction="${/[\u0600-\u06ff]/.test(s) ? "rtl" : "ltr"}" fill="${INK}"${bold ? ' font-weight="700"' : ""}${halo ? ' stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"' : ""}>${esc(s)}</text>`;
const SHAPES = {
  label: () => "",
  pc: (x, y) => `<rect x="${x - 27}" y="${y - 24}" width="54" height="36" rx="4"/><path d="M${x} ${y + 12}v9M${x - 16} ${y + 22}h32"/>`,
  server: (x, y) => `<rect x="${x - 20}" y="${y - 30}" width="40" height="54" rx="4"/><path d="M${x - 11} ${y - 17}h22M${x - 11} ${y - 6}h22"/>`,
  router: (x, y) => `<circle cx="${x}" cy="${y}" r="29"/><path d="M${x - 17} ${y}h34M${x} ${y - 17}v34M${x + 11} ${y - 6}l6 6-6 6M${x - 11} ${y - 6}l-6 6 6 6M${x - 6} ${y - 11}l6-6 6 6M${x - 6} ${y + 11}l6 6 6-6"/>`,
  switch: (x, y) => `<rect x="${x - 46}" y="${y - 21}" width="92" height="42" rx="5"/><path d="M${x - 26} ${y - 6}h52l-7-5M${x + 26} ${y + 7}h-52l7 5"/>`,
  hub: (x, y) => `<rect x="${x - 46}" y="${y - 21}" width="92" height="42" rx="5"/><path d="M${x - 26} ${y}h52M${x + 19} ${y - 6}l7 6-7 6M${x - 19} ${y - 6}l-7 6 7 6"/>`,
  cloud: (x, y) => `<path d="M${x - 45} ${y + 24}a22 22 0 0 1 2-43 30 30 0 0 1 56-8 25 25 0 0 1 32 25 17 17 0 0 1-3 26z"/>`,
};
const HALF = { label: -18, pc: 26, server: 32, router: 30, switch: 22, hub: 22, cloud: 26 };
export function svg({ h, nodes, links }) {
  const lines = [], labels = [], body = [];
  for (const [a, b, mid, atA, atB] of links) {
    const [, x1, y1] = nodes[a], [, x2, y2] = nodes[b], len = Math.hypot(x2 - x1, y2 - y1), flat = Math.abs(y2 - y1) < 12;
    lines.push(`<path d="M${x1} ${y1}L${x2} ${y2}"/>`);
    // a label beside its end of the line; on a level line above it, one end over the other's height so that two addresses never meet
    const put = (s, t) => s && labels.push(text(Math.round(x1 + (x2 - x1) * t), Math.round(y1 + (y2 - y1) * t) + (flat ? -14 : 7), s, { size: 20, halo: true }));
    const width = s => s.length * 11, off = n => (flat && /switch|hub/.test(nodes[n][0]) ? 58 : 38);
    put(mid, 0.5); if (atA) put(atA, (off(a) + width(atA) / 2) / len); if (atB) put(atB, 1 - (off(b) + width(atB) / 2) / len);
  }
  for (const [kind, x, y, name, ...sub] of Object.values(nodes)) {
    body.push(`<g fill="${FILL[kind]}" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${SHAPES[kind](x, y)}</g>`);
    const up = name.startsWith("^");
    if (up) labels.push(text(x, y - HALF[kind] - 10, name.slice(1), { bold: true, halo: true }));
    [up ? "" : name, ...sub].filter(Boolean).forEach((s, i) => labels.push(text(x, y + HALF[kind] + 24 + i * 25, s, { bold: s === name, halo: true, size: s === name ? 22 : 20 })));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${h}" viewBox="0 0 1000 ${h}" font-family="'DejaVu Sans',sans-serif"><rect width="1000" height="${h}" fill="#fff"/><g stroke="${INK}" stroke-width="3" fill="none">${lines.join("")}</g>${body.join("")}${labels.join("")}</svg>`;
}
const browser = await chromium.launch(), page = await browser.newPage({ deviceScaleFactor: 1.6, viewport: { width: 1000, height: 500 } });
const before = existsSync(MAP) ? JSON.parse(readFileSync(MAP, "utf8")) : {}, map = {};
for (const [key, spec] of Object.entries(DRAWINGS)) {
  await page.setContent(`<body style="margin:0">${svg(spec)}</body>`);
  const png = await page.locator("svg").screenshot(), sha = createHash("sha256").update(png).digest("hex").slice(0, 16);
  writeFileSync(OUT + sha + ".png", png); map[key] = sha;
}
await browser.close();
writeFileSync(MAP, JSON.stringify(map, null, 1) + "\n");
for (const [k, sha] of Object.entries(before)) if (!Object.values(map).includes(sha)) console.log("no longer named (" + k + "): " + sha + ".png");
console.log(Object.keys(map).length + " drawings");
