import type { VolunteerYear } from "./ownerApi";

// TV1 — «تطوعي+»: the school year of a volunteering center, as the owner types it (the server checks it again: lib/volunteer/centers.js).
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The school year that holds `today` (September to June), as the default of a new center. */
export function defaultSchoolYear(today: Date = new Date()): VolunteerYear {
  const y = today.getMonth() >= 7 ? today.getFullYear() : today.getFullYear() - 1;
  return { label: y + "-" + (y + 1), startsOn: y + "-09-01", endsOn: (y + 1) + "-06-30" };
}
/** The year as the server accepts it, or a message (the server checks again). */
export function yearProblem(year: VolunteerYear): string {
  if (!year.label.trim()) return "اكتب اسم السنة الدراسية.";
  if (!ISO_DATE.test(year.startsOn) || !ISO_DATE.test(year.endsOn) || Number.isNaN(Date.parse(year.startsOn)) || Number.isNaN(Date.parse(year.endsOn))) return "اكتب تاريخَي البداية والنهاية.";
  if (year.endsOn <= year.startsOn) return "تاريخ النهاية يجب أن يكون بعد البداية.";
  if ((Date.parse(year.endsOn) - Date.parse(year.startsOn)) / 86400000 > 400) return "السنة الدراسية أطول من المسموح.";
  return "";
}
