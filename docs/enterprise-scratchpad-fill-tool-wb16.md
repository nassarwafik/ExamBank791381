# WB16 — «تعبئة» as a clear tool in the scratch pad (المسودة)

## Owner request

WB13 / WB15 added the fill of closed shapes (a colour and a transparency). The owner could not find it: it sat in the tool
bar as an unlabelled second row of squares, greyed out with most tools. Owner decision (2026-12-09): «اجعلها أداة واضحة بزر تعبئة».

## Design

- A labelled tool button **«تعبئة»** in the board's tool bar: a bucket icon, the word, and a small swatch showing the fill
  that will be painted now (its colour at its transparency, or crossed out for «بلا تعبئة»). It is a disclosure
  (`aria-expanded`, `aria-controls`) and is never disabled.
- Pressing it opens a full-width row holding the unchanged group «تعبئة الأشكال»: «بلا تعبئة», the eight fill colours, and
  «شفافية التعبئة». Pressing it again closes the row; the choice is kept.
- With a tool that fills (rectangle, ellipse, pen with smart shapes, selection) the row has a one-line explanation. With
  any other tool the swatches stay disabled as before, but the row now **says** which tools fill and offers
  «ارسم مستطيلًا», which switches to the rectangle. There is no silent grey row any more.
- Nothing changes in what is drawn, saved or undone: `chooseFill` / `chooseFillAlpha` and the board model (WB13 / WB15)
  are untouched. Styling uses design tokens only, so it works in light and dark.

## Files

- `src/studentTools/ScratchPadTool.tsx`: the button, the row and the hint.
- `src/studentTools/studentTools.css`: `.stt-fill-toggle`, `.stt-fill-now`, `.stt-fill-panel`, `.stt-fill-hint`, `.stt-fill-go`.
- `src/studentTools/scratchPad.wb1.test.tsx`:
  - The WB13 / WB15 helpers open «تعبئة» first; no expectation was changed.
  - Two new WB16 tests: the disclosure and its preview; the hint and «ارسم مستطيلًا».

## Evidence

- Fail-first: both WB16 tests fail on baseline `6b6386d0` with "Unable to find an accessible element with the role "button" and name "تعبئة"".
- Checked in Chromium on a 1000 px desktop (light and dark) and a 400 px phone.
