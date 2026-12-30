"use strict";
// LD0 — a SUITE: every size × every repeat, one fresh school per run, then the report (report.js). The target is resolved (and a
// production-looking one refused) BEFORE any run starts.
const fs = require("node:fs");
const path = require("node:path");
const { normalizeConfig } = require("./plan");
const { resolveTargetInProcess } = require("./targets");
const { runOnce } = require("./harness");
const { buildReport, validateReport, toMarkdown } = require("./report");

const DEFAULT_PRICE_TABLE = path.join(__dirname, "price-table.placeholder.json");

function loadPriceTable(file = DEFAULT_PRICE_TABLE) {
  const t = JSON.parse(fs.readFileSync(file, "utf8"));
  if (t.schema !== "ld0-price-table/1" || typeof t.currency !== "string" || !t.storage || !t.functions || !t.classOf) throw new TypeError("LD0: the price table is not an ld0-price-table/1 document");
  if (t.assumption !== true) throw new TypeError("LD0: the price table must say assumption: true (the report never presents a price as a fact)");
  return t;
}

/**
 * @param {object} o  { sizes: number[], repeats, config (plan.js fields except users), storage, container, env, priceTable, git, onRun? }
 * → { report, problems } (problems = schema problems, empty when valid)
 */
async function runSuite(o = {}) {
  const sizes = o.sizes || [30, 150, 500];
  const repeats = o.repeats || 1;
  if (!Array.isArray(sizes) || !sizes.length || !sizes.every(n => Number.isInteger(n) && n >= 1)) throw new TypeError("LD0: sizes must be positive integers");
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 20) throw new TypeError("LD0: repeats must be an integer in [1, 20]");
  const env = o.env || process.env;
  const targetSpec = { storage: o.storage || "memory", container: o.container };
  const target = resolveTargetInProcess(targetSpec, env);
  if (!target.ok) { const e = new Error("LD0 target refused: " + target.code + (target.detail ? " — " + target.detail : "")); e.code = target.code; throw e; }
  const common = normalizeConfig({ ...(o.config || {}), users: sizes[0] });
  const runs = [];
  for (const users of sizes) {
    for (let repeat = 1; repeat <= repeats; repeat++) {
      // The same seed for every repeat of a size: the plan and the logical counts must come out identical, only timing may vary.
      const run = await runOnce({ ...common, users }, targetSpec, { runName: "u" + users + "-r" + repeat, env });
      runs.push({ run, repeat });
      if (typeof o.onRun === "function") o.onRun(run, repeat);
    }
  }
  const config = { ...common }; delete config.users;
  const report = buildReport({ runs, priceTable: o.priceTable || loadPriceTable(), config, target: target.describe, repeats, sizes, git: o.git || null });
  return { report, problems: validateReport(report) };
}

function writeReport(report, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const json = path.join(outDir, "ld0-report.json"), md = path.join(outDir, "ld0-report.md");
  fs.writeFileSync(json, JSON.stringify(report, null, 2) + "\n");
  fs.writeFileSync(md, toMarkdown(report) + "\n");
  return { json, md };
}

module.exports = { DEFAULT_PRICE_TABLE, loadPriceTable, runSuite, writeReport };
