// BGR49/BGR50 — «بجروتي+»: the calendar days left until an exam, and how they are said (the staff's early warning and the student's card).
const DAY = 86_400_000;
const isDay = (s: string): boolean => /^\d{4}-\d\d-\d\d$/.test(s);
/** Whole calendar days from one «YYYY-MM-DD» to another (NaN when either is not one). */
export const daysBetween = (from: string, to: string): number => (isDay(from) && isDay(to) ? Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY) : NaN);
/** «اليوم»، «غدًا»، «بعد يومين»، «بعد 5 أيام»، «بعد 30 يومًا». */
export const inDays = (days: number): string => (days === 0 ? "اليوم" : days === 1 ? "غدًا" : days === 2 ? "بعد يومين" : "بعد " + days + (days % 100 >= 3 && days % 100 <= 10 ? " أيام" : days % 100 >= 11 ? " يومًا" : " يوم"));
