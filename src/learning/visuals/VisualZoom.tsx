import { Suspense, useState } from "react";
import Dialog from "../../ui/Dialog";
import { IconSearch } from "../../icons";
import type { VisualBlock } from "../content/types";
import type { RegisteredVisual } from "./types";
import "./visualZoom.css";

/**
 * NET7 (docs/enterprise-net7-final.md) — a drawing of 791381 at a phone's width has small addresses and port names: «تكبير الرسم» opens
 * the same drawing in the shared modal, larger, in a box that scrolls. The same component is drawn again without its motion, so nothing
 * of it changes. The sizes, words and look are those of the question drawings (reader/DiagramFigure, BNET4).
 */
const STEPS = [100, 150, 200, 300] as const;

export default function VisualZoom({ block, Drawing }: { block: VisualBlock; Drawing: RegisteredVisual["component"] }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  // At an end the button is `aria-disabled`, not `disabled`: a disabled button drops the keyboard's focus out of the window.
  const move = (by: number) => setStep(s => Math.min(STEPS.length - 1, Math.max(0, s + by)));
  return <>
    <button type="button" className="learning-reader-zoombtn" onClick={() => setOpen(true)}><IconSearch size={16} aria-hidden="true" />تكبير الرسم</button>
    {open && (
      <Dialog open title={block.title || "الرسم التوضيحي"} size="lg" className="learning-reader-zoom" onClose={() => setOpen(false)} footer={<>
        <button type="button" className="eb-button" onClick={() => move(-1)} aria-disabled={step === 0}>تصغير</button>
        <span role="status" className="learning-reader-zoomstep">{STEPS[step]}%</span>
        <button type="button" className="eb-button" onClick={() => move(1)} aria-disabled={step === STEPS.length - 1}>تكبير</button>
      </>}>
        <div className="learning-reader-zoombox eb-visual-frame is-ltr is-zoomed" dir="ltr" tabIndex={0} role="region" aria-label="الرسم مكبّرًا، يمكن تحريكه">
          <div style={{ width: STEPS[step] + "%" }}><Suspense fallback={null}><Drawing ariaLabel={block.alt} reducedMotion /></Suspense></div>
        </div>
      </Dialog>
    )}
  </>;
}
