// WL-V — the «محاكي Regex» engine: it means what JavaScript's RegExp means (compared here, in the test only, on many patterns and
// values), it reads only its closed subset (anything else → an Arabic message, never a guess), and a runaway pattern stops at the
// step budget instead of freezing the page.
import { describe, it, expect } from "vitest";
import { findMatch, parseRegex, testValues, whole, REGEX_PATTERN_MAX } from "./regexEngine";
import { readRegexConfig, runRegexExercise } from "./regexExercise";

const node = (p: string) => { const r = parseRegex(p); if (!r.ok) throw new Error(p + ": " + r.error.message); return r.node; };

describe("regex engine — the same answers as RegExp", () => {
  const PATTERNS = [
    "\\d{9}", "^\\d{9}$", "^05\\d{8}$", "^05\\d-?\\d{7}$", "^\\d{7}$", "^\\S+@\\S+\\.\\S+$", "^[ء-ي ]{2,30}$", "^[A-Za-z0-9]{8,}$",
    "^\\d+(\\.\\d{1,2})?$", "^\\d{2}/\\d{2}/\\d{4}$", "(050|052)\\d+", "a.c", "[^0-9]+", "^(?:ab)+$", "x*", "a+?", "\\bcat\\b", "\\Bat",
    "colou?r", "^$", "[\\w.\\-]+@[\\w\\-]+", "\\s+", "\\W", "[a\\]b]", "a{2,}", "a{0,1}b", "^(a|ab)(c|bcd)(d*)$", "\\u0627+", "[-a]", "a|", "(a*)*b",
  ];
  const VALUES = ["", "123456789", "1234567890", "id:123456789", "0501234567", "050-1234567", "0601234567", "3000100", "sara@mail.com", "sara.mail.com",
    "سارة أحمد", "Ahmad", "Sara2025", "199.90", "12.345", "14/05/2008", "0521", "abc", "ac", "ababab", "aaa", "the cat sat", "concat", "color", "colour",
    "a b", "x]y", "abcd", "اا", "-", "aab", "b", "ab"];
  it.each(PATTERNS)("%s", p => {
    const n = node(p);
    const re = new RegExp(p);
    for (const v of VALUES) {
      const ours = findMatch(n, v);
      const theirs = re.exec(v);
      expect(ours === null ? null : ours === "slow" ? "slow" : [ours.start, v.slice(ours.start, ours.end)], p + " on «" + v + "»")
        .toEqual(theirs ? [theirs.index, theirs[0]] : null);
    }
  });
});

describe("regex engine — reads only its subset, in Arabic", () => {
  it.each([
    ["(abc", "لم يُغلق"], ["abc)", "زائد"], ["[0-9", "لم يُغلق"], ["*a", "لا شيء قبله"], ["[9-0]", "مقلوب"], ["a{3,1}", "الأدنى أكبر"],
    ["a\\", "وحدها"], ["(?=a)", "غير مدعوم"], ["(a)\\1", "غير مدعومة"], ["\\q", "غير معروف"], ["a**", "تكراران"], ["^*", "لا معنى"], ["a{2000}", "كبير جدًا"],
  ])("%s → %s", (p, words) => {
    const r = parseRegex(p);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain(words);
  });
  it("a pattern longer than the limit is refused", () => {
    expect(parseRegex("a".repeat(REGEX_PATTERN_MAX + 1)).ok).toBe(false);
  });
});

describe("regex engine — a runaway pattern stops, it never freezes the page", () => {
  it("(a+)+$ on thirty a's and a b is «slow», quickly", () => {
    const t = Date.now();
    expect(findMatch(node("(a+)+$"), "a".repeat(30) + "b")).toBe("slow");
    expect(Date.now() - t).toBeLessThan(2000);
    const [line] = testValues(node("(a+)+$"), ["a".repeat(30) + "b"]);
    expect(line.slow).toBe(true);
    expect(line.match).toBeNull();
  });
  it("the budget is counted: a small budget stops a pattern that a full one would finish", () => {
    expect(findMatch(node("(a+)+$"), "a".repeat(12) + "b", 1000)).toBe("slow");
    expect(findMatch(node("(a+)+$"), "a".repeat(12) + "b")).toBeNull();
  });
  it("whole(): the match covers the value from start to end", () => {
    const [part, all] = testValues(node("\\d{9}"), ["1234567890", "123456789"]);
    expect(whole(part)).toBe(false);
    expect(whole(all)).toBe(true);
  });
});

describe("regex exercise — strict config, goals", () => {
  const task = { mode: "task", pattern: "05", solution: "^05\\d{8}$", goals: [
    { label: "يقبل", check: "accepts", values: ["0501234567"] }, { label: "يرفض", check: "rejects", values: ["05012345678"] },
  ] };
  it("reads a good config and refuses anything unexpected", () => {
    expect(readRegexConfig(task)).not.toBeNull();
    expect(readRegexConfig({ mode: "example", pattern: "a", samples: ["a"] })).not.toBeNull();
    expect(readRegexConfig({ mode: "example", pattern: "a", samples: [] })).toBeNull();                 // an example needs values to try
    expect(readRegexConfig({ ...task, solution: undefined })).toBeNull();                                // a task needs its solution
    expect(readRegexConfig({ ...task, extra: 1 })).toBeNull();
    expect(readRegexConfig({ ...task, goals: [{ label: "x", check: "matches", values: ["a"] }] })).toBeNull();
    expect(readRegexConfig({ ...task, goals: [{ label: "x", check: "accepts", values: ["a\nb"] }] })).toBeNull();
    expect(readRegexConfig({ mode: "example", pattern: "a\nb", samples: ["a"] })).toBeNull();
  });
  it("a goal holds only when every one of its values is right; without ^ $ the reject goal fails", () => {
    const c = readRegexConfig(task)!;
    expect(runRegexExercise(c, "^05\\d{8}$", []).goals).toEqual([true, true]);
    expect(runRegexExercise(c, "05\\d{8}", []).goals).toEqual([true, false]);
    expect(runRegexExercise(c, "05", []).done).toBe(false);
    // a value the pattern could not finish («slow») is never a met goal — not even a «reject» one
    const slow = readRegexConfig({ ...task, goals: [{ label: "يرفض", check: "rejects", values: ["a".repeat(30) + "b"] }] })!;
    expect(runRegexExercise(slow, "(a+)+$", []).goals).toEqual([false]);
    const broken = runRegexExercise(c, "(05", []);
    expect(broken.error).toBeDefined();
    expect(broken.goals).toEqual([false, false]);
  });
});
