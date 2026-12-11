import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { AutomatonKind, LabDraft } from "./automataLab";
import { LAB_FILE_MAX_BYTES, LAB_FILE_NAME, labFileOf, readLabBytes } from "./automataLabFile";
import { download } from "./drawingExport";
import { LAB_PICTURE_ACCEPT } from "./automataLabImage";

/**
 * AUTO-J1 (docs/enterprise-automata-lab-a4.md §34; owner request 2026-12-11) — «ملف» of «مختبر الآلات», in a course BOOK only (an exam's
 * lab never shows it: a machine prepared before the exam is never brought into it):
 *   • «افتح من ملف…»: a JSON file saved here (or a machine in the course's format), or a PNG picture the lab saved — the machine it
 *     carries replaces the lab's machine, if the file is one (automataLabFile.ts decides; a refusal says why and changes nothing);
 *   • «احفظ ملف JSON»; «احفظ صورة PNG»: the drawing as a picture that carries the machine.
 * Everything happens on this device: the file is read by the browser and handed to the lab; nothing is sent anywhere.
 * `compact` (the studio's tool bar, one row): one «ملف» button that opens these as a menu; otherwise the three buttons in a row.
 * AUTO-I1 (docs/enterprise-automata-image-i1.md) — `onImage` (given only to a TEACHER whose access shows the paid capability, by the lab):
 * a fourth action «آلة من صورة…» hands a chosen picture to the lab. Choosing it sends NOTHING: the lab asks the teacher first.
 */
export type FileSaid = { ok: boolean; text: string };

const ACTIONS = [
  { id: "open", label: "افتح من ملف…" },
  { id: "json", label: "احفظ ملف JSON" },
  { id: "png", label: "احفظ صورة PNG (الآلة داخلها)" },
] as const;
const IMAGE = { id: "image", label: "آلة من صورة…" } as const;
type ActionId = (typeof ACTIONS)[number]["id"] | typeof IMAGE.id;

const TOO_LARGE = "الملف أكبر من أن يكون آلة من المختبر.";
const UNREADABLE = "تعذّرت قراءة الملف من هذا الجهاز.";

export default function AutomataLabFiles({ draft, kinds, compact, onOpen, onPicture, onImage, say }: {
  draft: LabDraft; kinds: readonly AutomatonKind[]; compact: boolean;
  /** The machine of an opened file (already checked), and the file's name. */
  onOpen: (draft: LabDraft, name: string) => void;
  /** «احفظ صورة PNG»: the lab saves its drawing (it owns it). */
  onPicture: () => void;
  /** AUTO-I1 — «آلة من صورة…»: the picture the teacher chose (not sent yet). Absent: the action is not offered. */
  onImage?: (file: File) => void;
  say: (said: FileSaid) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const actions = onImage ? [...ACTIONS, IMAGE] : ACTIONS;
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const picked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";   // the same file may be chosen again
    if (!file) return;
    if (file.size > LAB_FILE_MAX_BYTES) { say({ ok: false, text: TOO_LARGE }); return; }
    let bytes: Uint8Array;
    try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { say({ ok: false, text: UNREADABLE }); return; }
    const r = readLabBytes(bytes, kinds);
    if (!r.ok) { say({ ok: false, text: r.message }); return; }
    onOpen(r.draft, file.name);
  };
  const pickedImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onImage?.(file);
  };
  const saveJson = () => {
    const f = labFileOf(draft);
    if (!f.ok) { say({ ok: false, text: f.message }); return; }
    download(new Blob([f.text], { type: "application/json" }), LAB_FILE_NAME + ".json");
    say({ ok: true, text: "حُفظت الآلة في الملف machine.json في مجلد التنزيلات. «افتح من ملف» يعيدها إلى المختبر." });
  };
  const run = (id: ActionId) => { if (id === "open") input.current?.click(); else if (id === "json") saveJson(); else if (id === "image") imageInput.current?.click(); else onPicture(); };

  // the menu: its first item takes the focus; a press outside it, Esc or Tab closes it
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = () => { setOpen(false); button.current?.focus(); };
  const keys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const all = [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); all[(at + 1) % all.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); all[(at - 1 + all.length) % all.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); all[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); all.at(-1)?.focus(); }
  };

  const chooser = <>
    <input ref={input} type="file" accept=".json,application/json,image/png,.png" hidden tabIndex={-1} aria-hidden="true" onChange={picked} data-testid="alab-file-input" />
    {onImage && <input ref={imageInput} type="file" accept={LAB_PICTURE_ACCEPT} hidden tabIndex={-1} aria-hidden="true" onChange={pickedImage} data-testid="alab-image-input" />}
  </>;
  if (!compact) {
    return (
      <div className="stt-row alab-files" role="group" aria-label="ملف الآلة" data-testid="alab-files">
        {chooser}
        <span className="stt-label">ملف الآلة</span>
        {actions.map(a => <button key={a.id} type="button" className="stt-btn" onClick={() => run(a.id)} data-testid={"alab-file-" + a.id}>{a.label}</button>)}
      </div>
    );
  }
  return (
    <span className="alab-files is-menu" data-testid="alab-files">
      {chooser}
      <button ref={button} type="button" className="stt-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}
        title={onImage ? "افتح آلة من ملف أو من صورة، أو احفظ آلتك ملفًا أو صورة" : "افتح آلة من ملف، أو احفظ آلتك ملفًا أو صورة"} data-testid="alab-file-menu">ملف <span aria-hidden="true">▾</span></button>
      {open && (
        <div ref={menu} role="menu" aria-label="ملف الآلة" className="alab-menu" onKeyDown={keys}>
          {actions.map(a => <button key={a.id} type="button" role="menuitem" tabIndex={-1} className="alab-menu-item" onClick={() => { close(); run(a.id); }} data-testid={"alab-file-" + a.id}>{a.label}</button>)}
        </div>
      )}
    </span>
  );
}
