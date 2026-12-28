import type { ReactNode } from "react";
import type { Machine, RunStep } from "./automaton";
import { firstBaseline, KIND_TEXT, LINE_H, MIN_SCALE, type Placed, type Scene } from "./automatonScene";

// The VIEW of the state diagram (the layout is automatonScene.ts), shared by «تتبّع الآلة خطوة بخطوة» (AUTO-A1) and «صمّم الآلة»
// (AUTO-A3): a machine the learner builds is drawn exactly like the machines of the lessons. No state, no effects.

/** A PDA move «ادفع a,⏊/SAA» in right-to-left text: its operation word is Arabic, the move after the LAST space is left-to-right (it
 *  holds no space). That part is its own isolated left-to-right run, so a «/» or «⏊» at its end stays at its end: «اسحب c,A/» was
 *  drawn «/c,A اسحب». The text itself is unchanged (no invisible characters). */
function Move({ line }: { line: string }) {
  const at = line.lastIndexOf(" ");
  return <><tspan>{line.slice(0, at + 1)}</tspan><tspan direction="ltr" unicodeBidi="isolate">{line.slice(at + 1)}</tspan></>;
}

function Label({ pl, className, rtl, move }: { pl: Placed; className: string; rtl?: boolean; move?: boolean }) {
  const y = firstBaseline(pl);
  // text-anchor follows the text's direction: in right-to-left text «start» is the RIGHT edge, so a side anchor is mirrored
  const anchor = rtl && pl.anchor !== "middle" ? (pl.anchor === "start" ? "end" : "start") : pl.anchor;
  return (
    <text className={className} x={pl.at.x} y={y} textAnchor={anchor} direction={rtl ? "rtl" : "ltr"}>
      {pl.lines.map((l, i) => <tspan key={i} x={pl.at.x} dy={i === 0 ? 0 : LINE_H}>{move ? <Move line={l} /> : l}</tspan>)}
    </text>
  );
}

/** `hit` (an editor's drawing): every arrow carries its key (`data-edge`) and a wide invisible stroke, so it can be pressed with a mouse.
 *  `zoom` enlarges it (its box scrolls); `note` replaces the accepting states in its description, where the drawing does not tell them.
 *  `children` are drawn last, in the drawing's own coordinates (an editor's handles and the arrow being drawn). */
export function Diagram({ machine, scene, step, ids, live = true, hit = false, zoom = 1, note, children }: {
  machine: Machine; scene: Scene; step: Pick<RunStep, "active" | "used">; ids: string; live?: boolean; hit?: boolean; zoom?: number; note?: string; children?: ReactNode;
}) {
  const { pos, box, r: R } = scene;
  const width = Math.ceil(box.x2 - box.x1), height = Math.ceil(box.y2 - box.y1);
  const summary = KIND_TEXT[machine.kind] + " حالاته " + machine.states.join("، ") + "؛ البداية " + machine.start
    + "؛ " + (note ? note : machine.accept.length ? "القبول " + machine.accept.join("، ") : "لا حالة قبول") + "."
    + (live ? " الحالة الآن: " + (step.active.length ? step.active.join("، ") : "لا شيء") + "." : "");
  return (
    // LTR so a drawing wider than a phone scrolls from its LEFT edge, where the start state is
    <div className="learning-automaton-canvas" dir="ltr" tabIndex={0} role="region" aria-label="رسم الآلة">
      <svg className="learning-automaton-svg" viewBox={`${box.x1} ${box.y1} ${width} ${height}`} role="img" aria-label={summary}
        style={{ width: zoom * 100 + "%", maxWidth: width * zoom + "px", minWidth: Math.round(width * MIN_SCALE * zoom) + "px" }}>
        <defs>
          <marker id={ids + "-a"} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" className="learning-automaton-head" />
          </marker>
          <marker id={ids + "-u"} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" className="learning-automaton-head is-used" />
          </marker>
        </defs>
        <path d={scene.start.d} className="learning-automaton-edge is-start" markerEnd={`url(#${ids}-a)`} />
        {scene.edges.map(({ e, d, label }) => {
          const used = step.used.includes(e.key);
          return (
            <g key={e.key} className={"learning-automaton-arrow" + (used ? " is-used" : "")} data-edge={hit ? e.key : undefined} style={hit ? { cursor: "pointer" } : undefined}>
              {hit && <path d={d} fill="none" stroke="transparent" strokeWidth={16} pointerEvents="stroke" />}
              <path d={d} className={"learning-automaton-edge" + (used ? " is-used" : "")} markerEnd={`url(#${ids}-${used ? "u" : "a"})`} />
              <Label pl={label} className="learning-automaton-label" rtl={machine.kind === "PDA"} move={machine.kind === "PDA"} />
            </g>
          );
        })}
        {machine.states.map(s => {
          const p = pos[s];
          const on = step.active.includes(s);
          const acc = machine.accept.includes(s);
          return (
            <g key={s} className={"learning-automaton-state" + (on ? " is-active" : "") + (acc ? " is-accept" : "")}>
              <circle cx={p.x} cy={p.y} r={R} className="learning-automaton-circle" />
              {acc && <circle cx={p.x} cy={p.y} r={R - 5} className="learning-automaton-ring" />}
              <text x={p.x} y={p.y + scene.font / 3} textAnchor="middle" className="learning-automaton-name" style={{ fontSize: scene.font + "px" }}>{s}</text>
              {scene.stateLabels[s] && <Label pl={scene.stateLabels[s]} className="learning-automaton-statelabel" rtl />}
            </g>
          );
        })}
        {children}
      </svg>
    </div>
  );
}
