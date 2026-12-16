// Assignments home P1 — the row's ONE lifecycle badge and its time detail, the standalone Arabic counted nouns, and the row date.
import { describe, it, expect } from "vitest";
import { lifecycleOf, questionsLabel, marksLabel, attemptsLabel, minutesLabel, shortDate } from "./assignmentsHome";
import type { Item } from "./types";

const NOW = Date.parse("2026-10-16T12:00:00.000Z");
const H = 3600 * 1000, D = 24 * H;
const iso = (offset: number) => new Date(NOW + offset).toISOString();
const item = (over: Partial<Item>): Item => ({ assignmentId: "a", classId: "c1", className: "صف", title: "a", instructions: "", status: "published", openAt: iso(-D), dueAt: iso(5 * D), questionCount: 1, totalMarks: 10, maxAttempts: 1, ...over });
const view = (over: Partial<Item>) => { const l = lifecycleOf(item(over), NOW); return [l.badge, l.tone, l.detail]; };

describe("lifecycle badge", () => {
  it("one badge per state; the detail never repeats the badge's word", () => {
    expect(view({ status: "draft" })).toEqual(["مسودة", "warn", ""]);
    expect(view({ status: "archived" })).toEqual(["مؤرشف", "neutral", ""]);
    expect(view({ openAt: iso(2 * H) })).toEqual(["مجدول", "info", "يفتح بعد ساعتين"]);
    expect(view({})).toEqual(["مفتوح", "success", "يُغلق خلال 5 أيام"]);
    expect(view({ dueAt: "" })).toEqual(["مفتوح", "success", "بلا موعد نهائي"]);
    expect(view({ dueAt: iso(5 * H) })).toEqual(["يُغلق قريبًا", "warn", "يُغلق خلال 5 ساعات"]);
    expect(view({ dueAt: iso(-20 * D) })).toEqual(["مغلق", "neutral", "أُغلق منذ 20 يومًا"]);
  });
  it("past the due date inside the late window: «تسليم متأخر», then «مغلق» once the window ends", () => {
    const late = { windowHours: 24, deductionPercent: 10 };
    expect(view({ dueAt: iso(-2 * H), latePolicy: late } as Partial<Item>)).toEqual(["تسليم متأخر", "warn", "يقبل التسليم المتأخر خلال 22 ساعة"]);
    expect(view({ dueAt: iso(-2 * D), latePolicy: late } as Partial<Item>)).toEqual(["مغلق", "neutral", "أُغلق منذ يوم واحد"]);
  });
});

describe("counted nouns", () => {
  it("1 · 2 · 3–10 · 11+ in the nominative, fractions keep the singular", () => {
    expect([1, 2, 3, 10, 11, 28].map(questionsLabel)).toEqual(["سؤال واحد", "سؤالان", "3 أسئلة", "10 أسئلة", "11 سؤالًا", "28 سؤالًا"]);
    expect([1, 2, 7, 17, 17.5].map(marksLabel)).toEqual(["علامة واحدة", "علامتان", "7 علامات", "17 علامة", "17.5 علامة"]);
    expect([1, 2, 3, 11].map(attemptsLabel)).toEqual(["محاولة واحدة", "محاولتان", "3 محاولات", "11 محاولة"]);
    expect([1, 2, 5, 60].map(minutesLabel)).toEqual(["دقيقة واحدة", "دقيقتان", "5 دقائق", "60 دقيقة"]);
  });
});

describe("row date", () => {
  it("no seconds; the year only when it is not the current one; empty → «بدون موعد»", () => {
    const same = shortDate("2026-11-26T13:46:00.000Z", NOW), other = shortDate("2027-01-03T08:05:00.000Z", NOW);
    for (const s of [same, other]) expect(s).not.toMatch(/\d{1,2}[:٫]\d{2}[:٫]\d{2}/);
    expect(same).toBe(new Date("2026-11-26T13:46:00.000Z").toLocaleString("ar", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }));
    expect(other).toBe(new Date("2027-01-03T08:05:00.000Z").toLocaleString("ar", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }));
    expect(shortDate("", NOW)).toBe("بدون موعد");
    expect(shortDate("not a date", NOW)).toBe("بدون موعد");
  });
});
