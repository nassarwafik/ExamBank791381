import { useEffect, useRef } from "react";
import type { ShowMore } from "./useShowMore";
import "./show-more.css";

type BarProps = {
  state: ShowMore;
  /** The list's name, for the group's accessible name: «طول القائمة: {label}». */
  label: string;
  /** The id of the list or table the buttons reveal. */
  controls: string;
  /** What the list counts, for the status line: «يُعرض 6 من 20 {noun}». */
  noun?: string;
  /** Called after «عرض أقل», so the caller can bring the list's heading back into view. */
  onCollapse?: () => void;
};

/** The bar under a long list: how many are shown, «عرض N أخرى», and one toggle «عرض الكل (n)» / «عرض أقل». Nothing when the
 *  list fits in one step. The toggle keeps its place, so focus stays on it when «عرض المزيد» reaches the end. */
export function ShowMoreBar({ state, label, controls, noun = "", onCollapse }: BarProps) {
  const toggle = useRef<HTMLButtonElement | null>(null);
  const moveFocus = useRef(false);
  useEffect(() => {
    if (moveFocus.current && state.hidden === 0) { moveFocus.current = false; toggle.current?.focus(); }
  }, [state.hidden]);
  if (state.total <= state.step) return null;
  const next = Math.min(state.step, state.hidden);
  const open = state.hidden === 0;
  return (
    <div className="eb-show-more" role="group" aria-label={"طول القائمة: " + label}>
      <span className="eb-show-more-status" aria-live="polite">يُعرض <b>{state.shown}</b> من <b>{state.total}</b>{noun ? " " + noun : ""}</span>
      <span className="eb-show-more-meter" aria-hidden="true"><span style={{ inlineSize: Math.round(state.shown / state.total * 100) + "%" }} /></span>
      <span className="eb-show-more-actions">
        {state.hidden > 0 && <button type="button" className="eb-show-more-button" aria-controls={controls} onClick={() => { if (state.hidden <= state.step) moveFocus.current = true; state.more(); }}>عرض {next} أخرى</button>}
        <button ref={toggle} type="button" className="eb-show-more-button is-toggle" aria-controls={controls} aria-expanded={open}
          onClick={() => { if (open) { state.less(); onCollapse?.(); } else state.all(); }}>{open ? "عرض أقل" : "عرض الكل (" + state.total + ")"}</button>
      </span>
    </div>
  );
}
