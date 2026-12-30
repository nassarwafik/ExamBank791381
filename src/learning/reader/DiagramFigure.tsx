import { useCallback, useState, type ReactNode } from "react";
import Dialog from "../../ui/Dialog";
import { IconSearch } from "../../icons";
import type { DiagramBlock } from "../content/types";

/**
 * BNET4 (docs/enterprise-bnet-excellence.md) — the drawing of a question. The drawings of the exams are wide network maps with small port names
 * and addresses, unreadable at a phone's width: «تكبير الرسم» opens the same picture in the shared modal, larger, in a box that scrolls. A
 * drawing asks for it (`zoom`), so no other book changes. The picture is only enlarged, never redrawn or annotated, so no given of the question changes.
 */
const STEPS = [100, 150, 200, 300] as const;

export default function DiagramFigure({ block }: { block: DiagramBlock }) {
  const [open, setOpen] = useState(false);
  return (
    <figure className="learning-reader-figure">
      <img className="learning-reader-image" src={block.src} alt={block.decorative ? "" : block.alt} aria-hidden={block.decorative || undefined} loading="lazy" />
      {block.caption && <figcaption className="learning-reader-caption">{block.caption}</figcaption>}
      {block.zoom && <>
        <button type="button" className="learning-reader-zoombtn" onClick={() => setOpen(true)}><IconSearch size={16} aria-hidden="true" />تكبير الرسم</button>
        {open && <ZoomDialog block={block} onClose={() => setOpen(false)} />}
      </>}
    </figure>
  );
}

function ZoomDialog({ block, onClose }: { block: DiagramBlock; onClose: () => void }) {
  const [step, setStep] = useState(1);
  // At an end the button is `aria-disabled`, not `disabled`: a disabled button drops the keyboard's focus out of the window.
  const move = (by: number) => setStep(s => Math.min(STEPS.length - 1, Math.max(0, s + by)));
  return (
    <Dialog open title="رسم السؤال" size="lg" className="learning-reader-zoom" onClose={onClose} footer={<>
      <button type="button" className="eb-button" onClick={() => move(-1)} aria-disabled={step === 0}>تصغير</button>
      <span role="status" className="learning-reader-zoomstep">{STEPS[step]}%</span>
      <button type="button" className="eb-button" onClick={() => move(1)} aria-disabled={step === STEPS.length - 1}>تكبير</button>
    </>}>
      <div className="learning-reader-zoombox" dir="ltr" tabIndex={0} role="region" aria-label="الرسم مكبّرًا، يمكن تحريكه">
        <img src={block.src} alt={block.alt} style={{ width: STEPS[step] + "%" }} />
      </div>
    </Dialog>
  );
}

export type Verdict = (activityId: string, verdict: "right" | "wrong" | null) => void;

/** An answer on a page with drawings: once it is judged, «اعرض رسم السؤال هنا» keeps the givens beside the worked solution. */
export type DiagramAfterVerdictProps = { blocks: readonly DiagramBlock[]; onVerdict?: Verdict; children: (onVerdict: Verdict | undefined) => ReactNode };
export function DiagramAfterVerdict({ blocks, onVerdict, children }: DiagramAfterVerdictProps) {
  const [judged, setJudged] = useState(false);
  const [open, setOpen] = useState(false);
  const report = useCallback<Verdict>((id, verdict) => { setJudged(verdict !== null); if (verdict === null) setOpen(false); onVerdict?.(id, verdict); }, [onVerdict]);
  return <>
    {children(report)}
    {judged && (
      <details className="learning-reader-recall" onToggle={e => setOpen(e.currentTarget.open)}>
        <summary>اعرض رسم السؤال هنا</summary>
        {open && blocks.map(b => <DiagramFigure key={b.id} block={b} />)}
      </details>
    )}
  </>;
}
