// ES4 — a field shows its error when it is left. Leaving it WITH THE MOUSE OR A FINGER happens between the press and the release on the next
// control: a message that appears in between moves that control from under the pointer and its click is lost. So what would move the page waits
// until the press has ended. (A touch also sends mousedown before the focus moves, so one pair of events covers both.)
let pressed = false;
if (typeof document !== "undefined") {
  document.addEventListener("mousedown", () => { pressed = true; }, true);
  for (const end of ["mouseup", "dragend"]) document.addEventListener(end, () => { pressed = false; }, true);
}

/** Runs `show` now, or right after the click when a press is under way. */
export function afterPress(show: () => void): void {
  if (!pressed) { show(); return; }
  const ends = ["mouseup", "dragend"];
  const done = () => { for (const end of ends) document.removeEventListener(end, done, true); window.setTimeout(show, 0); };
  for (const end of ends) document.addEventListener(end, done, true);
}
