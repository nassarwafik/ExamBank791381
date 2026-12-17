// CS1 (owner request 2026-12-17) — each class has one stable colour tone, shared by its card in the class bar and the roster
// header of the selected class, so the teacher sees at a glance which class the roster below belongs to. The tone comes from the
// class id (never from its position), so it does not change when the list is filtered, sorted or archived. Presentation only.
export const CLASS_TONES = ["indigo", "teal", "orange", "violet", "sky", "green", "rose", "amber"] as const;
export type ClassTone = (typeof CLASS_TONES)[number];

export function classTone(classId: string): ClassTone {
  let h = 0;
  for (let i = 0; i < classId.length; i++) h = (h * 31 + classId.charCodeAt(i)) >>> 0;
  return CLASS_TONES[h % CLASS_TONES.length];
}
