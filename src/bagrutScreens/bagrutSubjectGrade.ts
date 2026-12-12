// BGR36 — «بجروتي+»: the grade a subject teacher's sheet sends (design record §50): a whole number from 0 to 100, or null when the text is
// not one. The server validates every grade again; this only keeps the sheet from sending what it would refuse.
export function typedGrade(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n >= 0 && n <= 100 ? n : null;
}
