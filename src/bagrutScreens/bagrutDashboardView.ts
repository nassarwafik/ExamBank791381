// BGR47 — «بجروتي+»: what the dashboard says beyond the counts (design record §61): a share beside a count, what holds the certificate
// back, and which students a pressed number shows. Pure. Every reason is the engine's own (certificate.reasons); this file only groups
// them, counts each student once under a reason, and tells what waits for an exam from what somebody has to do.
import type { CertificateReason, CertificateStatus, CompiledRules } from "../bagrut/engine";
import { labelOf, slotName, subjectName } from "./bagrutText";
import type { DashboardRow } from "./bagrutView";

/** «25%» of a group, whole numbers. Never «0%» for somebody nor «100%» while one is left out; "" for an empty group. */
export function shareText(count: number, total: number): string {
  if (total <= 0) return "";
  const percent = Math.round((count / total) * 100);
  if (count > 0 && percent === 0) return "أقل من 1%";
  return (count < total && percent === 100 ? 99 : percent) + "%";
}

export type Hold = {
  key: string; label: string;
  /** Closes by itself when the exams are taken and passed; the others wait for somebody's decision or work. */
  waiting: boolean;
  /** The students it holds back, and those of them nothing else holds back. */
  students: string[]; only: string[];
};
type Held = { key: string; label: string; waiting?: boolean };

/**
 * What holds ONE student back. The units a student is short of are left out when the requirements still open are enough to bring them:
 * that is the same thing twice. Short of units even if he passes everything still open is a hold of its own.
 */
export function studentHolds(c: CompiledRules, reasons: readonly CertificateReason[]): Held[] {
  const open = [...new Set(reasons.flatMap(r => (r.kind === "slotOpen" ? [r.subjectId] : [])))].map(id => c.subject.get(id)?.units ?? 0);
  const out = reasons.flatMap((r): Held[] => {
    switch (r.kind) {
      case "trackNotChosen": return [{ key: r.kind, label: "لم يُحدَّد المسار" }];
      case "trackUnknown": return [{ key: r.kind, label: "المسار غير موجود في قواعد الطبقة" }];
      case "subjectUnknown": return [{ key: r.kind, label: "مادة في الخطة غير موجودة في قواعد الطبقة" }];
      case "subjectNeedsDecision": return [{ key: r.kind + ":" + r.subjectId, label: "«" + subjectName(c, r.subjectId) + "»: إعفاء يحتاج قرار المركّز" }];
      case "subjectInvalid": return [{ key: r.kind + ":" + r.subjectId, label: "«" + subjectName(c, r.subjectId) + "»: سجل غير مقروء" }];
      case "unitsUnknown": return [{ key: r.kind + ":" + r.subjectId, label: "«" + subjectName(c, r.subjectId) + "»: عدد وحداتها غير محدَّد في القواعد" }];
      case "slotNotChosen": return [{ key: r.kind + ":" + r.slotId, label: "«" + slotName(c, r.slotId) + "»: لا مادة في الخطة لهذا المطلب" }];
      case "slotOpen": return [{ key: r.kind + ":" + r.slotId, label: "«" + slotName(c, r.slotId) + "»: لم تكتمل", waiting: true }];
      case "slotUnreachable": return [{ key: r.kind + ":" + r.slotId, label: "«" + slotName(c, r.slotId) + "»: لا يُبلَغ النجاح بالعلامات المسجَّلة" }];
      case "unitsShort":
        if (r.reachable < r.min) return [{ key: "unitsPlan", label: "الوحدات الممكن بلوغها أقل من المطلوب" }];
        return r.earned + open.reduce((a, b) => a + b, 0) >= r.min ? [] : [{ key: "unitsOpen", label: "وحدات من مواد لم تكتمل", waiting: true }];
      case "fiveUnitShort":
        if (r.reachable < r.min) return [{ key: "fivePlan", label: "مواد 5 وحدات الممكن بلوغها أقل من المطلوب" }];
        return r.earned + open.filter(u => u >= 5).length >= r.min ? [] : [{ key: "fiveOpen", label: "مادة 5 وحدات لم تكتمل", waiting: true }];
      case "schoolItemMissing": return [{ key: r.kind + ":" + r.itemId, label: "تقييم مدرسي لم يُنجَز: «" + labelOf(c.rules.eligibility.schoolItems.find(i => i.itemId === r.itemId)?.labels, r.itemId) + "»" }];
    }
  });
  return out.filter((h, i) => out.findIndex(x => x.key === h.key) === i);
}

/** What holds back the students of these rows, the most students first; as many, in the engine's order (the track before the units it lacks). */
export function holdsOf(c: CompiledRules, rows: readonly DashboardRow[]): Hold[] {
  const out = new Map<string, Hold>();
  for (const row of rows) {
    const mine = row.student.results ? studentHolds(c, row.student.results.certificate.reasons) : [];
    for (const h of mine) {
      const hold = out.get(h.key) || { key: h.key, label: h.label, waiting: Boolean(h.waiting), students: [], only: [] };
      if (!hold.students.includes(row.student.userId)) hold.students.push(row.student.userId);
      if (mine.length === 1 && !hold.only.includes(row.student.userId)) hold.only.push(row.student.userId);
      out.set(h.key, hold);
    }
  }
  return [...out.values()].sort((a, b) => b.students.length - a.students.length);
}

/** What the teacher pressed: a class, and within it one status or one hold (`only`: nothing else holds the student back). */
export type DashboardFilter = { classId: string | null; pick: { status: CertificateStatus | "unknown" } | { hold: string; only: boolean } | null };
export const NO_FILTER: DashboardFilter = { classId: null, pick: null };
export const samePick = (a: DashboardFilter["pick"], b: DashboardFilter["pick"]): boolean => JSON.stringify(a) === JSON.stringify(b);
export function pickedRows(rows: readonly DashboardRow[], holds: readonly Hold[], pick: DashboardFilter["pick"]): DashboardRow[] {
  if (!pick) return [...rows];
  if ("status" in pick) return rows.filter(r => (r.status ?? "unknown") === pick.status);
  const hold = holds.find(h => h.key === pick.hold), ids = new Set(hold ? (pick.only ? hold.only : hold.students) : []);
  return rows.filter(r => ids.has(r.student.userId));
}
