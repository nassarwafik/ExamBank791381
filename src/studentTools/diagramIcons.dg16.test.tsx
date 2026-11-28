// @vitest-environment happy-dom
// DG16 — twenty more icons for the templates' library, online store, clinic, school and hotel (at the owner's request):
//   • eight people in «أشخاص» (faceless busts like the others: white coats, a stethoscope, a chef's hat, a guard's cap, a held object);
//   • a fifth group, «التعليم والصحة والخدمات», with its own circle colour;
//   • each drawn with plain shapes only, found by an Arabic and an English word, the ids unique and the older ones unchanged.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { IconGlyph } from "./diagramIcons";
import { findIcons, ICONS, ICON_GROUPS, iconOf, isIconId } from "./diagramIconSet";

const PEOPLE_ADDED: Record<string, [string, string, string]> = {
  doctor: ["طبيب", "دكتور", "doctor"],
  nurse: ["ممرّضة", "ممرضه", "nurse"],
  pharmacist: ["صيدلاني", "صيدليه", "pharmacist"],
  librarian: ["أمين مكتبة", "مكتبه", "library"],
  guest: ["نزيل", "ضيف", "guest"],
  chef: ["طاهٍ", "طباخ", "chef"],
  guard: ["حارس أمن", "حارس", "guard"],
  parent: ["وليّ أمر", "ولي امر", "parent"],
};
const SERVICES_ADDED: Record<string, [string, string, string]> = {
  book: ["كتاب", "قراءه", "book"],
  school: ["مدرسة", "مدرسه", "school"],
  certificate: ["شهادة", "شهاده", "diploma"],
  board: ["سبّورة", "سبوره", "blackboard"],
  hospital: ["مستشفى", "مستشفي", "hospital"],
  medicine: ["دواء", "علاج", "medicine"],
  stethoscope: ["سمّاعة طبية", "سماعه", "stethoscope"],
  appointment: ["موعد طبي", "حجز موعد", "appointment"],
  bed: ["سرير", "غرفه فندق", "bed"],
  roomKey: ["مفتاح الغرفة", "مفتاح", "room key"],
  suitcase: ["حقيبة سفر", "سفر", "suitcase"],
  restaurant: ["مطعم", "وجبه", "restaurant"],
};
const ADDED = { ...PEOPLE_ADDED, ...SERVICES_ADDED };
const draw = (id: string, backdrop?: string) => renderToStaticMarkup(<svg><IconGlyph id={id} x={0} y={0} backdrop={backdrop} /></svg>);

describe("DG16 — the new icons", () => {
  it("the people join «أشخاص»; the things make a fifth group, last, «التعليم والصحة والخدمات»; ids stay unique", () => {
    expect(ICON_GROUPS.at(-1)).toBe("التعليم والصحة والخدمات");
    for (const [id, [label]] of Object.entries(PEOPLE_ADDED)) { expect(iconOf(id)?.group, id).toBe("أشخاص"); expect(iconOf(id)?.label, id).toBe(label); }
    for (const [id, [label]] of Object.entries(SERVICES_ADDED)) { expect(iconOf(id)?.group, id).toBe("التعليم والصحة والخدمات"); expect(iconOf(id)?.label, id).toBe(label); }
    expect(ICONS.filter(i => i.group === "التعليم والصحة والخدمات").map(i => i.id)).toEqual(Object.keys(SERVICES_ADDED));
    expect(Object.keys(ADDED).every(isIconId)).toBe(true);
    expect(new Set(ICONS.map(i => i.id)).size).toBe(ICONS.length);
    // the earlier icons keep their ids and their order
    expect(ICONS.filter(i => !(i.id in ADDED)).map(i => i.id).slice(0, 3)).toEqual(["manager", "managerF", "employee"]);
    expect(iconOf("team")?.group).toBe("أشخاص");
  });
  it("each is drawn (not the «?»), with plain shapes only: a circle and a drawing, no text, id or clip path", () => {
    const question = /d="(M26,25 Q26,18[^"]*)"/.exec(draw("nope"))![1];
    const seen = new Set<string>();
    for (const id of Object.keys(ADDED)) {
      const svg = draw(id);
      expect(svg, id).not.toContain(question);
      expect(svg, id).toMatch(/<circle cx="32" cy="32" r="30"/);
      expect((svg.match(/<(path|rect|circle|ellipse|polygon)\b/g) ?? []).length, id).toBeGreaterThanOrEqual(4);
      expect(svg, id).not.toMatch(/<text|<image|clip-path|clipPath|<use|\sid=|url\(|href/);
      seen.add(svg.replace(/^[\s\S]*?r="30"[^>]*>/, ""));
    }
    expect(seen.size).toBe(Object.keys(ADDED).length);   // twenty different drawings
  });
  it("the new group has its own circle colour; a component's colour replaces it", () => {
    const groupFill = /<circle cx="32" cy="32" r="30" fill="([^"]+)"/;
    const fills = ICON_GROUPS.map(g => groupFill.exec(draw(ICONS.find(i => i.group === g)!.id))![1]);
    expect(new Set(fills).size).toBe(5);
    expect(groupFill.exec(draw("doctor"))![1]).toBe(groupFill.exec(draw("manager"))![1]);
    expect(draw("hospital", "#ffe4e6")).toContain('r="30" fill="#ffe4e6"');
  });
  it("each is found by its name, another Arabic word as typed (without hamza or shadda, ة as ه) and an English word", () => {
    for (const [id, words] of Object.entries(ADDED))
      for (const w of words) expect(findIcons(w).map(i => i.id), id + " ← " + w).toContain(id);
    expect(findIcons("DOCTOR").map(i => i.id)).toEqual(["doctor"]);
    expect(findIcons("مستشفى").map(i => i.id)).toEqual(["hospital"]);
    // the earlier searches are unchanged by the new words
    expect(findIcons("مدير").map(i => i.id)).toEqual(["manager", "managerF"]);
    expect(findIcons("زبون").map(i => i.id)).toEqual(["customer", "customerF"]);
  });
});
