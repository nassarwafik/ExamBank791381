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
