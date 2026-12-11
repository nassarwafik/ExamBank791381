// @vitest-environment happy-dom
// AUTO-I1 (docs/enterprise-automata-image-i1.md) — «آلة من صورة», the lab's side WITHOUT the screen:
//   • the picture that is sent is a COPY made on the device (reduced, on white, JPEG) — or the file is refused before anything is sent;
//   • the server's answer is UNTRUSTED: the machine goes through the lab's own file reader, the notes are a few plain lines, and a
//     refusal says what the teacher can do (a retry is offered only when the service failed);
//   • the teacher's reader sends ONE request a picture, with the session's headers, the picture as the body.
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  LAB_PICTURE_FILE_MAX, LAB_PICTURE_SENT_MAX, LAB_PICTURE_SIDE, pictureSize, prepareLabPicture, readImageReply, readSummary, type PictureTools,
} from "./automataLabImage";
import { LAB_IMAGE_CAPABILITY, teacherLabImageReader } from "./labImageContext";
import { checkDraft } from "./automataLab";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const FA = ["DFA", "NFA"] as const;
const EXAMPLE = { kind: "DFA", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"], transitions: [["q0", "a", "q1"], ["q0", "b", "q0"], ["q1", "a", "q1"], ["q1", "b", "q0"]] };

const readImageReplyDraft = () => { const r = readImageReply({ status: 200, body: { ok: true, automaton: EXAMPLE } }, FA); if (!r.ok) throw new Error(r.message); return r.draft; };

/** A device whose pictures are `width`×`height`, and what its canvas was asked to do. */
function device(width: number, height: number, out: { size?: number; type?: string } = {}) {
  const log: string[] = [];
  let closed = 0;
  const tools: PictureTools = {
    decode: async () => ({ width, height, close: () => { closed++; } }) as never,
    canvas: (w, h) => ({
      getContext: () => ({
        set fillStyle(v: string) { log.push("fill " + v); },
        fillRect: (x: number, y: number, fw: number, fh: number) => log.push("rect " + [x, y, fw, fh].join(",")),
        drawImage: (_: unknown, x: number, y: number, dw: number, dh: number) => log.push("draw " + [x, y, dw, dh].join(",")),
      }),
      toBlob: (done: BlobCallback, type: string, quality: number) => { log.push("encode " + type + " " + quality + " " + w + "x" + h); done(new Blob([new Uint8Array(out.size ?? 1000)], { type: out.type ?? type })); },
    }) as never,
  };
  return { tools, log, closed: () => closed };
}
const file = (type: string, size = 10) => new File([new Uint8Array(size)], "صف 9ب — أحمد.png", { type });

describe("I1 — the picture that is sent is a copy made on the device", () => {
  it("the copy's size: the picture's own when small, its longer side reduced otherwise (never enlarged, never 0)", () => {
    expect(pictureSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(pictureSize(LAB_PICTURE_SIDE, 10)).toEqual({ width: LAB_PICTURE_SIDE, height: 10 });
    expect(pictureSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(pictureSize(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(pictureSize(20000, 64)).toEqual({ width: 1600, height: 5 });
    expect(pictureSize(100000, 1).height).toBe(1);
  });

  it("a phone's photo: drawn reduced on WHITE and encoded again as JPEG — the file itself (its name, its data) is never what leaves", async () => {
    const d = device(4000, 3000);
    const r = await prepareLabPicture(file("image/png", 5_000_000), d.tools);
    expect(r).toMatchObject({ ok: true, width: 1600, height: 1200 });
    if (!r.ok) return;
    expect(r.picture.type).toBe("image/jpeg");
    expect(r.picture).not.toBeInstanceOf(File);
    expect(d.log).toEqual(["fill #ffffff", "rect 0,0,1600,1200", "draw 0,0,1600,1200", "encode image/jpeg 0.92 1600x1200"]);
    expect(d.closed()).toBe(1);
  });

  it("refused before anything is decoded: a file that is not a picture, and one over the limit", async () => {
    const decode = vi.fn();
    const tools = { decode, canvas: vi.fn() } as unknown as PictureTools;
    for (const type of ["application/pdf", "image/svg+xml", "image/gif", "text/html", ""]) expect(await prepareLabPicture(file(type), tools)).toEqual({ ok: false, message: "اختر صورة PNG أو JPEG." });
    expect(await prepareLabPicture(file("image/jpeg", LAB_PICTURE_FILE_MAX + 1), tools)).toMatchObject({ ok: false, message: expect.stringContaining("15") });
    expect(decode).not.toHaveBeenCalled();
  });

  it("refused: a picture the device cannot open, one too small to hold a drawing, a canvas that gives nothing, a copy over the server's limit", async () => {
    const broken = { decode: async () => { throw new Error("no"); }, canvas: vi.fn() } as unknown as PictureTools;
    expect(await prepareLabPicture(file("image/png"), broken)).toEqual({ ok: false, message: "تعذّر فتح هذه الصورة على هذا الجهاز." });
    const small = device(63, 500);
    expect(await prepareLabPicture(file("image/png"), small.tools)).toMatchObject({ ok: false, message: expect.stringContaining("صغيرة") });
    expect(small.closed()).toBe(1);
    expect(await prepareLabPicture(file("image/png"), device(500, 500, { size: 0 }).tools)).toMatchObject({ ok: false });
    expect(await prepareLabPicture(file("image/png"), device(500, 500, { size: LAB_PICTURE_SENT_MAX + 1 }).tools)).toMatchObject({ ok: false, message: expect.stringContaining("قصّها") });
    const noContext = { decode: async () => ({ width: 500, height: 500 }), canvas: () => ({ getContext: () => null }) } as unknown as PictureTools;
    expect(await prepareLabPicture(file("image/png"), noContext)).toMatchObject({ ok: false });
  });
});

describe("I1 — the server's answer is read strictly", () => {
  it("a machine and its notes: the lab's draft of it (checked as a file is)", () => {
    const r = readImageReply({ status: 200, body: { ok: true, automaton: EXAMPLE, notes: ["لم يُقرأ سهم البداية؛ اعتُبرت q0 حالة البداية: صحّحها إن لزم."] } }, FA);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.draft).toMatchObject({ kind: "DFA", states: ["q0", "q1"], alphabet: ["a", "b"], start: "q0", accept: ["q1"] });
    expect(checkDraft(r.draft).machine).toEqual(expect.objectContaining({ kind: "DFA", states: ["q0", "q1"] }));
    expect(r.notes).toEqual(["لم يُقرأ سهم البداية؛ اعتُبرت q0 حالة البداية: صحّحها إن لزم."]);
    expect(readSummary(r.draft)).toBe("حالتان و٤ انتقالات");
  });

  it("the notes: plain short lines only — at most 8, each at most 200 characters, nothing that is not text", () => {
    const notes = [" سطر\n\tأول ", 7, null, { text: "x" }, ["y"], "", "ب".repeat(500), ...Array.from({ length: 20 }, (_, i) => "ملاحظة " + i)];
    const r = readImageReply({ status: 200, body: { ok: true, automaton: EXAMPLE, notes } }, FA);
    if (!r.ok) throw new Error(r.message);
    expect(r.notes).toHaveLength(8);
    expect(r.notes[0]).toBe("سطر أول");
    expect(r.notes[1]).toHaveLength(200);
    expect(r.notes.every(n => typeof n === "string")).toBe(true);
    for (const none of [undefined, "نص", { 0: "x" }, 5]) {
      const q = readImageReply({ status: 200, body: { ok: true, automaton: EXAMPLE, notes: none } }, FA);
      expect(q).toMatchObject({ ok: true, notes: [] });
    }
  });

  it("an answer that is not a machine the lab opens is REFUSED, whatever the status says — the machine is never taken as it came", () => {
    const bad: unknown[] = [
      null, "x", [EXAMPLE], JSON.stringify(EXAMPLE),
      { ...EXAMPLE, start: "q9" },                                      // a start state that is not a state
      { ...EXAMPLE, transitions: [["q0", "a", "q7"]] },                  // an arrow to nowhere
      { ...EXAMPLE, transitions: [["q0", "ab", "q1"]] },                 // a symbol that is not one
      { ...EXAMPLE, states: ["q0", "<img src=x onerror=1>"] },           // a name the course does not allow
      { ...EXAMPLE, kind: "PDA" },                                       // not what this reading gives
      { ...EXAMPLE, states: Array.from({ length: 30 }, (_, i) => "s" + i) },
    ];
    for (const automaton of bad) {
      const r = readImageReply({ status: 200, body: { ok: true, automaton, notes: [] } }, FA);
      expect(r.ok, JSON.stringify(automaton)).toBe(false);
      if (!r.ok) expect(r.again).toBe(false);
    }
  });

  it("only the format's own fields reach the lab: anything else in the answer is left behind", () => {
    const r = readImageReply({ status: 200, body: { ok: true, automaton: { ...EXAMPLE, extra: "<script>", layout: "x" }, notes: [], more: 1 } }, FA);
    if (!r.ok) throw new Error(r.message);
    expect(JSON.stringify(r.draft)).not.toContain("script");
    expect(Object.keys(r.draft).sort()).toEqual(Object.keys(readImageReplyDraft()).sort());
  });

  it("a kind this lab does not allow is refused (a non-deterministic reading in a lab of deterministic automata only)", () => {
    const nfa = { ...EXAMPLE, kind: "NFA", transitions: [...EXAMPLE.transitions, ["q0", "a", "q0"]] };
    expect(readImageReply({ status: 200, body: { ok: true, automaton: nfa, notes: [] } }, FA).ok).toBe(true);
    expect(readImageReply({ status: 200, body: { ok: true, automaton: nfa, notes: [] } }, ["DFA"])).toMatchObject({ ok: false, again: false });
  });

  it("a refusal says what to do; a retry is offered only when the service failed", () => {
    const said = (status: number, body: unknown = {}) => readImageReply({ status, body }, FA);
    expect(said(403, { ok: false, code: "CAPABILITY_DENIED", error: "x" })).toEqual({ ok: false, message: "قراءة الآلة من صورة غير مفعّلة لحسابك. يفعّلها مالك المنصة من صلاحياتك.", again: false });
    expect(said(401)).toMatchObject({ ok: false, message: expect.stringContaining("سجّل الدخول"), again: false });
    expect(said(429)).toMatchObject({ ok: false, message: expect.stringContaining("حدّ"), again: false });
    expect(said(413, { error: "الصورة أكبر من الحد المسموح (3 ميغابايت)." })).toEqual({ ok: false, message: "الصورة أكبر من الحد المسموح (3 ميغابايت).", again: false });
    expect(said(415, { error: "تُقرأ صورة PNG أو JPEG فقط." })).toMatchObject({ message: "تُقرأ صورة PNG أو JPEG فقط.", again: false });
    expect(said(502, { error: "تعذّر الوصول إلى خدمة الذكاء الاصطناعي حاليًا؛ أعد المحاولة لاحقًا." })).toMatchObject({ ok: false, again: true });
    expect(said(504, null)).toEqual({ ok: false, message: "تعذّرت قراءة الصورة. أعد المحاولة.", again: true });
    expect(said(500, "<html>")).toMatchObject({ ok: false, again: true });
    // 200 without a machine: the server's own sentence (no diagram, a kind not read yet)
    expect(said(200, { ok: false, code: "NO_DIAGRAM", message: "لم يُعثر في الصورة على رسم آلة." })).toEqual({ ok: false, message: "لم يُعثر في الصورة على رسم آلة.", again: false });
    expect(said(200, { ok: false })).toMatchObject({ ok: false, message: "لم تُقرأ آلة من هذه الصورة." });
    expect(said(200, { ok: "true", automaton: EXAMPLE })).toMatchObject({ ok: false });   // `ok` is true itself, or it is not a machine
    expect(said(200, { ok: true })).toMatchObject({ ok: false });
    // a sentence is text, and short
    expect(said(418, { error: { a: 1 } })).toMatchObject({ message: "تعذّرت قراءة الصورة. أعد المحاولة." });
    const long = said(400, { error: "خ".repeat(2000) });
    expect(!long.ok && long.message.length).toBe(300);
  });

  it("noise never throws: any body, any status", () => {
    const bodies: unknown[] = [undefined, null, 0, "", [], [[]], { ok: true, automaton: { __proto__: null } }, { ok: true, automaton: Object.create({ kind: "DFA" }) }, { ok: true, automaton: { kind: "DFA", states: null } }];
    for (const body of bodies) for (const status of [200, 201, 204, 302, 400, 403, 500, 0, NaN]) expect(() => readImageReply({ status, body }, FA)).not.toThrow();
    for (const body of bodies) expect(readImageReply({ status: 200, body }, FA).ok).toBe(false);
  });

  it("the summary of what was read", () => {
    const d = (states: number, arrows: number) => ({ states: Array.from({ length: states }, (_, i) => "q" + i), cells: Object.fromEntries(Array.from({ length: arrows }, (_, i) => ["k" + i, ["q0"]])) }) as never;
    expect(readSummary(d(1, 0))).toBe("حالة واحدة ولا انتقال");
    expect(readSummary(d(2, 1))).toBe("حالتان وانتقال واحد");
    expect(readSummary(d(3, 2))).toBe("٣ حالات وانتقالان");
    expect(readSummary(d(11, 12))).toBe("١١ حالة و١٢ انتقالًا");
  });
});

describe("I1 — the teacher's reader", () => {
  it("one POST a picture: the session's headers, the picture's type, the picture as the body, never cached", async () => {
    const fetched = vi.fn(async () => new Response(JSON.stringify({ ok: true, automaton: EXAMPLE, notes: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetched);
    const picture = new Blob([new Uint8Array(4)], { type: "image/jpeg" });
    const signal = new AbortController().signal;
    const reply = await teacherLabImageReader({ "x-builder-token": "T", Authorization: "Bearer T" })(picture, signal);
    expect(reply).toEqual({ status: 200, body: { ok: true, automaton: EXAMPLE, notes: [] } });
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched).toHaveBeenCalledWith("/api/automaton-image", { method: "POST", headers: { "x-builder-token": "T", Authorization: "Bearer T", "Content-Type": "image/jpeg" }, body: picture, cache: "no-store", signal });
  });

  it("an answer that is not JSON: its status, no body (the lab then refuses it)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>502</html>", { status: 502 })));
    const reply = await teacherLabImageReader({})(new Blob(["x"], { type: "image/png" }));
    expect(reply).toEqual({ status: 502, body: null });
    expect(readImageReply(reply, FA)).toMatchObject({ ok: false, again: true });
  });
});

describe("I1 — who may be offered «آلة من صورة»: the teacher's book reader only", () => {
  const sources = (dir: string): string[] => readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
  const all = sources("src").map(path => ({ path: path.replace(/\\/g, "/"), text: readFileSync(path, "utf8") }));

  it("ONE place provides a reader of pictures — the teacher's learning-materials page — with the capability the owner grants by name", () => {
    expect(all.filter(f => f.text.includes("LabImageContext.Provider")).map(f => f.path)).toEqual(["src/learning/LearningMaterialsPage.tsx"]);
    expect(all.filter(f => /\bteacherLabImageReader\(/.test(f.text) && !f.path.endsWith("labImageContext.ts")).map(f => f.path)).toEqual(["src/learning/LearningMaterialsPage.tsx"]);
    const page = all.find(f => f.path === "src/learning/LearningMaterialsPage.tsx")!.text;
    expect(page).toMatch(/const mayReadPictures = useCan\(\)\(LAB_IMAGE_CAPABILITY\);/);
    expect(page).toMatch(/token && mayReadPictures \? teacherLabImageReader\(teacherTrainingHeaders\(token\)\) : null/);
    expect(LAB_IMAGE_CAPABILITY).toBe("learning.automatonImage.use");
  });

  it("the route is named in one client file, and the context is read by the lab alone", () => {
    expect(all.filter(f => f.text.includes("/api/automaton-image")).map(f => f.path)).toEqual(["src/studentTools/labImageContext.ts"]);
    expect(all.filter(f => /useContext\(LabImageContext\)/.test(f.text)).map(f => f.path)).toEqual(["src/studentTools/AutomataLabTool.tsx"]);
  });
});
