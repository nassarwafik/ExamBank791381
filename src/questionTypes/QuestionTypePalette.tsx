import { useId, useMemo, useRef, useState } from "react";
import Dialog from "../ui/Dialog";
import { listQuestionTypes, type QuestionTypeCategory } from "../questionTypeCatalog";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../questionTypeAliases";
import { chipsFor, typeDescription, typeIcon, typeKeywords } from "./typePresentation";
import { CODING_PRESETS, CODING_PRESET_LANGUAGES, buildCodingPreset, type CodingPresetLanguage } from "../codingPresets";
import type { BuilderQuestion } from "../examTypes";
import { presetEntryId, type ShelfEntry } from "../studio/typeShelf";
import { foldArabic } from "../students/rosterText";
import "./questionTypes.css";

// Phase 16A — the Question Type Palette (lazy): one card per catalog / plugin type with icon, Arabic label, description,
// grading mode and capability chips; search, category tabs, arrow-key navigation, empty state, RTL, narrow screens. UI state
// lives here only — nothing is persisted into the exam. Selecting a card hands the KEY to the host, which creates the
// question through the canonical factory.
// Phase 19F — the «أنماط أسئلة البرمجة» group: six AUTHORING PRESETS (write a program, fix a bug, complete code, complete code with
// locked parts, predict the output, trace the execution). Each card says exactly what it creates (an existing type + version); picking
// one hands the host a COMPLETE question built by the pure preset factory (src/codingPresets.ts). Shown only when the host accepts
// a node (`onPickNode`).
// ES5 — `shelf` (the Exam Studio): the subject's types, the starred and the last used ones above every type, and a star on each card. Hidden
// while the teacher searches or opens a category, so the answer to the search comes first. Without it the palette is as before.
export type PaletteShelf = {
  subjects: readonly { key: string; label: string }[]; subject: string; onSubject: (key: string) => void;
  rows: readonly { title: string; entries: readonly ShelfEntry[]; empty?: string }[];
  starred: (id: string) => boolean; onStar: (id: string) => void; starsFull: boolean;
  /** The entry picked, before its question is handed over. */
  onUse: (id: string) => void;
  question: (id: string) => BuilderQuestion | null;
};
type Props = { open: boolean; onClose: () => void; onPick: (key: string) => void; onPickNode?: (q: BuilderQuestion) => void; shelf?: PaletteShelf };
const LANGUAGE_LABELS: Record<CodingPresetLanguage, string> = { python: "Python", java: "Java", csharp: "C#" };
const fold = (s: string) => foldArabic(s.normalize("NFKC")).replace(/[()/،.:؛«»]/g, " ");
/** ES5 — every word of the search, in any order and any usual spelling (أ / ا، ة / ه، ى / ي, with or without «ال»), in the card's own words. */
const matches = (query: string, ...own: string[]) => {
  const hay = " " + fold(own.join(" ")) + " ";
  return fold(query).split(/\s+/).filter(Boolean).every(w => hay.includes(w) || (w.length > 4 && w.startsWith("ال") && hay.includes(w.slice(2))));
};

export default function QuestionTypePalette({ open, onClose, onPick, onPickNode, shelf }: Props) {
  const [query, setQuery] = useState("");
  const [presetLanguage, setPresetLanguage] = useState<CodingPresetLanguage>("python");
  const [predictVehicle, setPredictVehicle] = useState<"multipleChoice" | "shortAnswer">("multipleChoice");
  const presetsId = useId();
  const [category, setCategory] = useState<QuestionTypeCategory | "all">("all");
  const listRef = useRef<HTMLDivElement>(null);
  const searchId = useId();
  const types = useMemo(() => listQuestionTypes(), []);
  const visible = useMemo(() => {
    return types.filter(d => (category === "all" || d.category === category) && matches(query, d.label, typeDescription(d), d.key, typeKeywords(d)));
  }, [types, query, category]);
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const cards = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-testid=qt-card]") ?? []);
    const i = cards.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0 || !cards.length) return;
    let next = i;
    if (e.key === "ArrowDown" || e.key === "ArrowLeft") next = Math.min(cards.length - 1, i + 1);
    else if (e.key === "ArrowUp" || e.key === "ArrowRight") next = Math.max(0, i - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = cards.length - 1;
    else return;
    e.preventDefault(); cards[next].focus();
  };
  const categories: (QuestionTypeCategory | "all")[] = ["all", ...CATEGORY_ORDER];
  const presets = useMemo(() => {
    if (!onPickNode || (category !== "all" && category !== "interactive")) return [];
    return CODING_PRESETS.filter(p => matches(query, p.label, p.description, "برمجة كود", p.key));
  }, [onPickNode, category, query]);
  const star = (id: string, label: string) => shelf && (
    <button type="button" className="qt-star" aria-pressed={shelf.starred(id)} aria-label={"المفضلة: " + label} title={shelf.starred(id) ? "إزالة من المفضلة" : shelf.starsFull ? "المفضلة ممتلئة؛ أزل نوعًا منها أولًا" : "إضافة إلى المفضلة"}
      disabled={shelf.starsFull && !shelf.starred(id)} onClick={() => shelf.onStar(id)}>{shelf.starred(id) ? "★" : "☆"}</button>
  );
  const pickEntry = (e: ShelfEntry) => {
    const node = e.preset ? buildCodingPreset(e.preset.key, { language: e.preset.language as CodingPresetLanguage, vehicle: e.preset.vehicle }) : shelf?.question(e.id);
    if (node && onPickNode) { shelf?.onUse(e.id); onPickNode(node); }
  };
  const shelfOpen = shelf && category === "all" && !query.trim();
  return (
    <Dialog open={open} onClose={onClose} size="lg" title="إضافة سؤال" className="qt-palette-dialog">
      <div className="qt-palette" dir="rtl">
        <p className="sb-hint">اختر نوع السؤال. يعرض كل بطاقة طريقة التصحيح والقدرات المتاحة للنوع.</p>
        <div className="qt-palette-tools">
          <label className="qt-search" htmlFor={searchId}><span className="iex-visually-hidden">ابحث عن نوع سؤال</span><input id={searchId} type="search" className="sb-input" role="searchbox" aria-label="ابحث عن نوع سؤال" placeholder="ابحث عن نوع سؤال…" value={query} onChange={e => setQuery(e.target.value)} /></label>
          <div className="qt-tabs" role="tablist" aria-label="فئات الأنواع">
            {categories.map(c => <button key={c} type="button" role="tab" aria-selected={category === c} className={"qt-tab" + (category === c ? " is-active" : "")} onClick={() => setCategory(c)}>{c === "all" ? "الكل" : CATEGORY_LABELS[c]}</button>)}
          </div>
        </div>
        {shelfOpen && (
          <section className="qt-shelf" aria-label="الأقرب إليك" data-testid="qt-shelf">
            <label className="qt-presets-lang"><span>المادة</span>
              <select className="sb-input" value={shelf.subject} onChange={e => shelf.onSubject(e.target.value)} aria-label="المادة التي تُعرض أنواعها أولًا">
                {shelf.subjects.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            {shelf.rows.map(row => (row.entries.length > 0 || row.empty) && (
              <div key={row.title} className="qt-shelf-row" role="group" aria-label={row.title}>
                <h3>{row.title}</h3>
                {row.entries.length === 0 && <p className="sb-hint">{row.empty}</p>}
                {row.entries.map(e => <button key={e.id} type="button" className="qt-shelf-item" data-entry={e.id} onClick={() => pickEntry(e)}>{e.label}{e.preset && <small>مثال تعدّله</small>}</button>)}
              </div>
            ))}
            <h3 className="qt-all-title">جميع الأنواع</h3>
          </section>
        )}
        {presets.length > 0 && onPickNode && (
          <section className="qt-presets" aria-labelledby={presetsId} data-testid="qt-coding-presets">
            <div className="qt-presets-head">
              <h3 id={presetsId}>أنماط أسئلة البرمجة</h3>
              <label className="qt-presets-lang"><span>لغة الأمثلة</span>
                <select className="sb-input" value={presetLanguage} onChange={e => setPresetLanguage(e.target.value as CodingPresetLanguage)} aria-label="لغة البرمجة لأمثلة الأنماط">
                  {CODING_PRESET_LANGUAGES.map(l => <option key={l} value={l}>{LANGUAGE_LABELS[l]}</option>)}
                </select>
              </label>
            </div>
            <p className="sb-hint">النمط ينشئ سؤالًا من نوع موجود بمحتوى مثال تعدّله؛ لا يُنشئ أي اختبار مخفي — التصحيح الآلي يحتاج اختبارات مخفية تكتبها وتتحقق منها بنفسك.</p>
            <div className="qt-grid" role="list" aria-label="أنماط أسئلة البرمجة">
              {presets.map(p => (
                <div key={p.key} role="listitem" className="qt-preset-item">
                  <button type="button" className="qt-card qt-preset-card" data-testid="qt-preset-card" data-preset-key={p.key}
                    aria-describedby={presetsId + "-" + p.key}
                    onClick={() => { const node = buildCodingPreset(p.key, { language: presetLanguage, vehicle: predictVehicle }); if (node) { shelf?.onUse(presetEntryId(p.key, presetLanguage, predictVehicle)); onPickNode(node); } }}>
                    <span className="qt-card-icon" aria-hidden="true">{"</>"}</span>
                    <span className="qt-card-body">
                      <strong className="qt-card-label">{p.label}</strong>
                      <span className="qt-card-desc">{p.description}</span>
                      <span className="qt-preset-creates" id={presetsId + "-" + p.key} data-testid="qt-preset-creates">{"ينشئ: " + (p.key === "predictOutput" ? (predictVehicle === "shortAnswer" ? "إجابة قصيرة مع كود مرفق للقراءة فقط؛ لا يُشغَّل أي كود. انتبه: المطابقة نصية وتتجاهل المسافات وحالة الأحرف، وما لا يطابق يذهب للمراجعة اليدوية." : "اختيار من متعدد مع كود مرفق للقراءة فقط؛ لا يُشغَّل أي كود.") : p.creates)}</span>
                    </span>
                  </button>
                  {star(presetEntryId(p.key, presetLanguage, predictVehicle), p.label + " " + LANGUAGE_LABELS[presetLanguage])}
                  {p.key === "predictOutput" && (
                    <label className="qt-presets-lang"><span>طريقة الإجابة</span>
                      <select className="sb-input" value={predictVehicle} onChange={e => setPredictVehicle(e.target.value as "multipleChoice" | "shortAnswer")} aria-label="طريقة إجابة توقع الناتج">
                        <option value="multipleChoice">اختيار من متعدد (موصى به)</option>
                        <option value="shortAnswer">إجابة قصيرة</option>
                      </select>
                    </label>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
        {visible.length === 0
          ? <div className="qt-empty" data-testid="qt-empty" role="status">لا توجد أنواع مطابقة لبحثك.</div>
          : <div className="qt-grid" ref={listRef} onKeyDown={onKey} role="list" aria-label="أنواع الأسئلة">
            {visible.map(d => {
              const card = <button key={d.key} type="button" className="qt-card" data-testid="qt-card" data-type-key={d.key} onClick={() => { shelf?.onUse("type:" + d.key); onPick(d.key); }}>
                <span className="qt-card-icon" aria-hidden="true">{typeIcon(d)}</span>
                <span className="qt-card-body">
                  <strong className="qt-card-label">{d.label}</strong>
                  <span className="qt-card-desc">{typeDescription(d)}</span>
                  <span className="qt-chips">{chipsFor(d).map(ch => <span key={ch} className="qt-chip">{ch}</span>)}</span>
                </span>
                <span className="qt-card-cat">{CATEGORY_LABELS[d.category]}</span>
              </button>;
              return shelf ? <div key={d.key} role="listitem" className="qt-star-item">{card}{star("type:" + d.key, d.label)}</div> : card;
            })}
          </div>}
      </div>
    </Dialog>
  );
}
