// NET6 (docs/enterprise-net6-reader.md) — at the end of each unit: where the same subject is revised (the booklet 791381s) and which
// bagrut questions ask about it (791381b). Text, not links: the platform has no link between two books, and a class may hold only one of
// them. Every id below is a page that exists; net6.links.test.ts checks the unit's title and the question's number against the two books.
import type { InlineSpan } from "../../types";
import type { Extra } from "./enrich";

/** unit → its section in the booklet, and pages of 791381b as [page id, exam, question]. */
export interface UnitLinks { page: string; booklet: [id: string, title: string][]; exams: [pageId: string, exam: string, question: string][] }

const E19 = "صيف 2019", E20 = "صيف 2020", E21 = "صيف 2021", E21b = "صيف 2021 — موعد العاجزين", E22 = "صيف موعد خاص 2022", E23 = "صيف 2023", E24 = "صيف 2024", E25 = "صيف 2025", E26 = "صيف 2026";
const MODULE: Record<string, string> = { [E24]: "m01", [E25]: "m02", [E26]: "m03", [E23]: "m04", [E22]: "m05", [E21]: "m06", [E21b]: "m07", [E20]: "m08", [E19]: "m09" };
const q = (exam: string, at: string, question: string): [string, string, string] => ["791381b-" + MODULE[exam] + "-" + at, exam, question];

export const UNIT_LINKS: readonly UnitLinks[] = [
  { page: "791381-m01-l02-p03", booklet: [["791381s-m01", "أساسيات الشبكات"]], exams: [q(E24, "l02-p14", "14")] },
  { page: "791381-m02-l01-p09", booklet: [["791381s-m02", "الأعداد والتحويل بينها"]], exams: [q(E24, "l02-p01", "1"), q(E25, "l02-p01", "1"), q(E22, "l02-p12", "12"), q(E21, "l03-p08", "4 ب")] },
  { page: "791381-m07-l02-p04", booklet: [["791381s-m03", "عناوين IP"]], exams: [q(E23, "l02-p01", "1"), q(E26, "l02-p12", "11"), q(E21b, "l02-p04", "1 د"), q(E20, "l02-p09", "2 د")] },
  { page: "791381-m08-l03-p04", booklet: [["791381s-m04", "الفئات وقناع الشبكة و CIDR"]], exams: [q(E24, "l02-p16", "16"), q(E25, "l02-p08", "8"), q(E23, "l02-p08", "8"), q(E19, "l03-p05", "3 هـ")] },
  { page: "791381-m09-l03-p01", booklet: [["791381s-m05", "أجهزة الشبكات"]], exams: [q(E24, "l02-p21", "21"), q(E23, "l03-p06", "18"), q(E26, "l02-p24", "23"), q(E19, "l04-p02", "7 ب")] },
  { page: "791381-m10-l02-p01", booklet: [["791381s-m06", "أنواع شبكات الاتصال (أشكال التوصيل)"]], exams: [q(E23, "l02-p11", "11"), q(E25, "l02-p03", "3"), q(E26, "l02-p13", "12"), q(E20, "l02-p03", "1 ج")] },
  { page: "791381-m11-l02-p02", booklet: [["791381s-m07", "الكوابل وعنوان MAC"]], exams: [q(E25, "l02-p15", "15"), q(E23, "l02-p05", "5"), q(E19, "l03-p01", "3 أ")] },
  { page: "791381-m12-l04-p01", booklet: [["791381s-m08", "أنواع الرسائل"]], exams: [q(E24, "l02-p10", "10"), q(E25, "l02-p11", "11"), q(E26, "l02-p06", "6"), q(E23, "l02-p10", "10")] },
  { page: "791381-m13-l03-p03", booklet: [["791381s-m09", "نموذج OSI ونموذج TCP/IP"]], exams: [q(E26, "l02-p01", "1"), q(E25, "l03-p05", "23 د"), q(E23, "l03-p04", "16"), q(E22, "l02-p05", "5")] },
  { page: "791381-m14-l03-p02", booklet: [["791381s-m10", "البروتوكولات"]], exams: [q(E25, "l02-p14", "14"), q(E26, "l02-p25", "24"), q(E24, "l03-p10", "26 ط"), q(E22, "l02-p03", "3")] },
  { page: "791381-m15-l02-p03", booklet: [["791381s-m11", "أوامر فحص الشبكة"]], exams: [q(E24, "l02-p06", "6"), q(E23, "l04-p03", "27"), q(E20, "l03-p02", "3 ب–هـ"), q(E21b, "l03-p11", "4 هـ")] },
  { page: "791381-m16-l05-p01", booklet: [["791381s-m12", "المجالات والمفاهيم"]], exams: [q(E23, "l02-p07", "7"), q(E25, "l02-p19", "19"), q(E19, "l03-p15", "5 هـ"), q(E21, "l02-p11", "2 هـ")] },
  { page: "791381-m17-l02-p04", booklet: [["791381s-m13", "أمان الشبكات"]], exams: [q(E21, "l04-p02", "7 ب"), q(E19, "l03-p07", "4 ب"), q(E23, "l03-p09", "21")] },
  { page: "791381-m18-l03-p01", booklet: [["791381s-m14", "تجزئة البيانات والمصافحة الثلاثية"]], exams: [q(E23, "l03-p02", "14"), q(E22, "l04-p07", "31"), q(E21b, "l03-p06", "3 و"), q(E19, "l03-p20", "6 هـ")] },
  { page: "791381-m03-l04-p04", booklet: [["791381s-m15", "برمجة السويتش من CLI"], ["791381s-m16", "الشبكات الافتراضية VLAN"], ["791381s-m17", "Native و Tagged و Untagged"]], exams: [q(E26, "l03-p04", "25 ج"), q(E21b, "l03-p09", "4 ج"), q(E21, "l03-p15", "5 ج"), q(E22, "l03-p04", "16")] },
  { page: "791381-m19-l02-p03", booklet: [["791381s-m18", "إدارة VLAN مركزيًا: VTP"]], exams: [q(E19, "l02-p10", "2 هـ"), q(E19, "l04-p01", "7 أ"), q(E20, "l02-p07", "2 ب"), q(E21, "l02-p08", "2 ب")] },
  { page: "791381-m04-l03-p02", booklet: [["791381s-m19", "Trunk و Router on a Stick"]], exams: [q(E24, "l03-p17", "26 ط ز"), q(E26, "l02-p03", "3"), q(E19, "l04-p03", "7 ج"), q(E23, "l04-p05", "29")] },
  { page: "791381-m20-l02-p04", booklet: [["791381s-m20", "المنطقة العازلة DMZ والشبكات اللاسلكية"]], exams: [q(E20, "l03-p11", "5 د"), q(E20, "l03-p12", "5 هـ"), q(E19, "l03-p18", "6 ج")] },
  { page: "791381-m21-l01-p03", booklet: [["791381s-m21", "IPv6 والمنافذ Ports"]], exams: [q(E23, "l02-p06", "6"), q(E21, "l04-p05", "7 هـ"), q(E22, "l03-p08", "20"), q(E19, "l03-p14", "5 د")] },
  { page: "791381-m22-l03-p04", booklet: [["791381s-m22", "بروتوكول DHCP"]], exams: [q(E26, "l03-p08", "25 ز"), q(E23, "l04-p06", "30"), q(E24, "l03-p11", "26 ي"), q(E19, "l04-p04", "7 د")] },
  { page: "791381-m23-l02-p03", booklet: [["791381s-m23", "حماية المنافذ Port Security"]], exams: [q(E23, "l04-p04", "28"), q(E22, "l03-p09", "21"), q(E21, "l02-p06", "1 و"), q(E20, "l04-p01", "7 أ")] },
  { page: "791381-m24-l03-p01", booklet: [["791381s-m24", "حماية أجهزة Cisco بكلمات المرور"]], exams: [q(E24, "l03-p06", "26 هـ"), q(E21, "l02-p01", "1 أ"), q(E19, "l03-p10", "4 هـ"), q(E20, "l04-p04", "7 د–هـ")] },
  { page: "791381-m05-l03-p02", booklet: [["791381s-m25", "مرجع أوامر Cisco"]], exams: [q(E24, "l02-p11", "11"), q(E25, "l02-p17", "17"), q(E21b, "l04-p02", "7 ب"), q(E22, "l02-p01", "1")] },
  { page: "791381-m25-l01-p06", booklet: [["791381s-m25", "مرجع أوامر Cisco"]], exams: [q(E23, "l03-p11", "23"), q(E22, "l03-p11", "23"), q(E21b, "l03-p23", "6 هـ"), q(E19, "l03-p12", "5 ب")] },
  { page: "791381-m26-l01-p03", booklet: [["791381s-m26", "الشبكة الواسعة WAN"]], exams: [q(E21b, "l03-p16", "5 د"), q(E21b, "l03-p17", "5 هـ")] },
  { page: "791381-m27-l03-p05", booklet: [["791381s-m27", "مفاهيم التوجيه Routing"], ["791381s-m28", "بروتوكول OSPF"], ["791381s-m29", "بروتوكول EIGRP وجدول التوجيه"]], exams: [q(E25, "l03-p11", "23 ي"), q(E26, "l03-p10", "25 ط"), q(E22, "l04-p03", "27"), q(E20, "l03-p13", "6")] },
  { page: "791381-m06-l02-p02", booklet: [["791381s-m30", "قوائم التحكم بالوصول ACL"]], exams: [q(E25, "l03-p08", "23 ز"), q(E22, "l04-p04", "28"), q(E23, "l04-p07", "31"), q(E20, "l04-p03", "7 ج")] },
];
export const EXAM_MODULE_TITLE = (exam: string) => "بجروت " + exam;

const T = (text: string): InlineSpan => ({ text });
const S = (text: string): InlineSpan => ({ text, style: "strong" });

export const NET6: readonly Extra[] = UNIT_LINKS.map(u => {
  const byExam = new Map<string, string[]>();
  for (const [, exam, question] of u.exams) byExam.set(exam, [...(byExam.get(exam) ?? []), question]);
  return {
    page: u.page,
    blocks: [{
      id: u.page.slice(7) + "-l01", type: "callout" as const, origin: "teacher-enrichment" as const, revision: true as const, kind: "tip" as const, title: "راجع وتدرّب",
      spans: [
        T("ملخّص هذه الوحدة في كتاب "), S("أوراق تلخيص شبكات الاتصال"), T(u.booklet.length > 1 ? "، في الوحدات: " : "، في الوحدة: "), S(u.booklet.map(b => "«" + b[1] + "»").join("، ")),
        T(". أسئلة عن الموضوع في كتاب "), S("«791381 حلول امتحانات بجروت»"), T(": "), T([...byExam].map(([exam, qs]) => exam + " (السؤال " + qs.join("، والسؤال ") + ")").join("؛ ")), T(". افتح من الكتابين ما هو متاح لصفّك."),
      ],
    }],
  };
});
