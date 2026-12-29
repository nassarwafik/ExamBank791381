// CS-B1 (docs/enterprise-csharp-simulator-to-editor-csb.md; owner request 2026-12-11) — the PROOF that what «افتح في محرر C#» hands
// from a simulator of «أسس علم الحاسوب» (899371) is the program the real compiler ran:
//   • every simulator («تتبّع البرنامج خطوة خطوة», 22) traces a walkthrough whose clean program was compiled and run by the csharp@1
//     toolchain (src/learning/content/899371/guided/proofs.json, bound by sha to the exact text run: wrapProgram(code) + its input);
//   • the editor's program (editorProgram), once the lab adds the class as it does for every program without one (tools/csharp-lab/Lab.cs
//     Wrap), is that very text but for white space between tokens — so it compiles, and prints what the simulator's last step shows.
// Needs no Docker: it reads the served content and the recorded proofs.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { wrapProgram, proofSha } from "./prove-899371-practice.mjs";
import { editorProgram, programShape } from "../src/studentTools/csharpEditorHandoff";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = join(ROOT, "api", "src", "data", "learning-content", "899371");
const PROOFS = JSON.parse(readFileSync(join(ROOT, "src", "learning", "content", "899371", "guided", "proofs.json"), "utf8")).proofs;
const LAB = readFileSync(join(ROOT, "tools", "csharp-lab", "Lab.cs"), "utf8");

/** Every csharp-trace simulator of the served course, in the book's order. */
function simulators() {
  const out = [];
  for (const f of readdirSync(CONTENT).filter(f => f.endsWith(".json")).sort()) {
    const mod = JSON.parse(readFileSync(join(CONTENT, f), "utf8"));
    for (const lesson of mod.lessons) for (const page of lesson.pages) for (const b of page.blocks)
      if (b.type === "simulation" && b.simulationType === "csharp-trace") out.push({ pageId: page.id, id: b.id, code: b.config.code, stdin: b.config.stdin, steps: b.config.steps });
  }
  return out;
}
/** The lab's own rule, read from its source so this test fails if the lab's rule changes. */
const labPrefix = /const string WrapPrefix = "([^"]*)";/.exec(LAB)?.[1];
const labWraps = /static string Wrap\(string source\) => DeclaresClass\.IsMatch\(source\) \? source : WrapPrefix \+ source \+ "\\n\}\\n";/.test(LAB);
const labDeclaresClass = /DeclaresClass = new Regex\(@"([^"]*)"/.exec(LAB)?.[1];
const inLab = source => (new RegExp(labDeclaresClass).test(source) ? source : labPrefix + source + "\n}\n");
const tokens = s => s.replace(/\s+/g, "");
const bySha = new Map(Object.entries(PROOFS).map(([key, p]) => [p.sha, { key, ...p }]));
const ALL = simulators();

describe("CS-B1 — the simulators of 899371 open as the program the compiler ran", () => {
  it("the lab's wrap rule is the one this proof relies on", () => {
    expect(labPrefix).toBe("public class Program { ");
    expect(labDeclaresClass).toBe("\\bclass\\s+[A-Za-z_]");
    expect(labWraps).toBe(true);
  });

  it("22 simulators: 18 printed as statements, 2 as a bare Main, 2 with their classes; one reads input", () => {
    expect(ALL).toHaveLength(22);
    const shapes = ALL.map(s => programShape(s.code));
    expect(shapes.filter(s => s === "statements")).toHaveLength(18);
    expect(shapes.filter(s => s === "members")).toHaveLength(2);
    expect(shapes.filter(s => s === "class")).toHaveLength(2);
    expect(ALL.filter(s => s.stdin !== undefined)).toHaveLength(1);
  });

  it("every simulator: the editor's program, as the lab compiles it, is the proven text — and prints the simulator's output", () => {
    for (const s of ALL) {
      const proven = wrapProgram(s.code);
      const proof = bySha.get(proofSha(proven, s.stdin));
      expect(proof, s.pageId + ": no recorded compiler run for this program and input").toBeTruthy();
      expect(proof.compileExit, s.pageId).toBe(0);
      expect(tokens(inLab(editorProgram(s.code))), s.pageId).toBe(tokens(proven));
      expect(s.steps[s.steps.length - 1].out, s.pageId).toBe(proof.stdout);
    }
  });

  it("a statements program is only moved inside Main: its lines, in order, each indented by four spaces", () => {
    for (const s of ALL.filter(s => programShape(s.code) === "statements")) {
      const lines = editorProgram(s.code).split("\n");
      expect(lines.slice(0, 2)).toEqual(["static void Main()", "{"]);
      expect(lines[lines.length - 1]).toBe("}");
      expect(lines.slice(2, -1).map(l => (l ? l.slice(4) : l))).toEqual(s.code.split("\n"));
      expect(lines.slice(2, -1).every(l => l === "" || l.startsWith("    "))).toBe(true);
    }
  });

  it("the C# code blocks of the two books, as «افتح في محرر C#» hands them: the statements ones inside Main, the others as printed", () => {
    const shapes = course => {
      const n = { statements: 0, members: 0, class: 0 };
      const dir = join(ROOT, "api", "src", "data", "learning-content", course);
      for (const f of readdirSync(dir).filter(f => f.endsWith(".json")).sort()) {
        const walk = node => {
          if (Array.isArray(node)) return node.forEach(walk);
          if (!node || typeof node !== "object") return;
          if (node.type === "code" && node.language === "csharp") {
            const shape = programShape(node.code);
            n[shape]++;
            expect(editorProgram(node.code) === node.code, node.id).toBe(shape !== "statements");
          }
          Object.values(node).forEach(walk);
        };
        walk(JSON.parse(readFileSync(join(dir, f), "utf8")));
      }
      return n;
    };
    expect(shapes("899371")).toEqual({ statements: 385, members: 195, class: 113 });
    expect(shapes("899271d")).toEqual(JSON.parse(readFileSync(new URL("./ds-course/inventory.json", import.meta.url), "utf8")).codeShapes);
  });

  it("no program of the two books holds a verbatim or raw string (indenting its lines would change what it prints)", () => {
    for (const course of ["899371", "899271d"]) {
      const dir = join(ROOT, "api", "src", "data", "learning-content", course);
      for (const f of readdirSync(dir).filter(f => f.endsWith(".json"))) {
        const walk = node => {
          if (Array.isArray(node)) return node.forEach(walk);
          if (!node || typeof node !== "object") return;
          if (typeof node.code === "string") expect(/@"|"""/.test(node.code), f).toBe(false);
          Object.values(node).forEach(walk);
        };
        walk(JSON.parse(readFileSync(join(dir, f), "utf8")));
      }
    }
  });
});
