import { useContext, useRef, useState, type ReactNode } from "react";
import { OpenLists } from "./openLists";

const FIRST = 10;

/**
 * BGR56 (owner decision 2026-12-25) — a long list of students on a PHONE shows its first ten, then a button with how many there are.
 * The style sheet hides the rest (and the button is there) only on a phone: on a wider screen the list is whole, as before.
 * `children` is the list itself; `of` names it, and the page remembers by it that the list was opened, while a card is open.
 */
export default function BagrutFirstTen({ count, of, children }: { count: number; of: string; children: ReactNode }) {
  const opened = useContext(OpenLists), [all, setAll] = useState(() => opened?.has(of) ?? false), box = useRef<HTMLDivElement>(null);
  const long = count > FIRST && !all;
  const show = () => {
    opened?.add(of); setAll(true);
    // the button goes away: the focus moves to the first student it uncovered (a name that opens nothing, on the owner's page, takes it itself)
    requestAnimationFrame(() => {
      const next = box.current?.querySelector<HTMLElement>(":scope > ul > li:nth-child(" + (FIRST + 1) + ")"), name = next?.querySelector("button");
      if (next && !name) next.tabIndex = -1;
      (name || next)?.focus();
    });
  };
  return (
    <div ref={box} className={"eb-bg-first" + (long ? " is-short" : "")}>
      {children}
      {long && <button type="button" className="eb-button eb-bg-more" aria-label={"عرض الكل (" + count + "): " + of} onClick={show}>عرض الكل ({count})</button>}
    </div>
  );
}
