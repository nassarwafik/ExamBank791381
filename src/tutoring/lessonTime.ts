// Tadris+ TU1 — the lesson time between the <input type="datetime-local"> (the teacher's local clock) and the stored ISO instant.

const pad = (n: number) => String(n).padStart(2, "0");

/** A stored ISO instant → the value of a datetime-local input in this device's time zone ("" when none or unreadable). */
export function isoToLocalInput(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}

/** A datetime-local value → an ISO instant ("" for an empty or unreadable value). */
export function localInputToIso(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

/**
 * Tadris+ TU10 — «تتكرر أسبوعيًا»: `count` ISO instants, one a week from a datetime-local value, on THIS device's calendar, so the lesson
 * keeps its local day and hour across a daylight-saving change. [] for an empty or unreadable value. The server checks the spacing.
 */
export function weeklyTimes(value: string, count: number, everyWeeks: 1 | 2 = 1): string[] {
  if (!value) return [];
  const first = new Date(value);
  if (Number.isNaN(first.getTime())) return [];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + 7 * everyWeeks * i, first.getHours(), first.getMinutes());
    out.push(d.toISOString());
  }
  return out;
}

/** «الثلاثاء 1 ديسمبر، 5:00 م» — the lesson time for people, or "بلا موعد". */
export function lessonWhen(iso: string): string {
  if (!iso) return "بلا موعد";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "بلا موعد";
  return d.toLocaleString("ar", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
}

export function durationText(minutes: number): string {
  if (!minutes) return "";
  if (minutes === 60) return "ساعة";
  if (minutes === 120) return "ساعتان";
  if (minutes % 60 === 0 && minutes > 120) return minutes / 60 + " ساعات";
  return minutes + " دقيقة";
}

/** Tadris+ TU10 — «حصتان» · «6 حصص» · «16 حصة» (Arabic number agreement); `object` gives the dual after a verb's object: «حصتين». */
export function lessonsCount(n: number, object = false): string {
  if (n === 2) return object ? "حصتين" : "حصتان";
  return n >= 3 && n <= 10 ? n + " حصص" : n + " حصة";
}
