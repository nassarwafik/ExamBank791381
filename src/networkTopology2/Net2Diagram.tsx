import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Net2Config, Net2Device, Net2Link } from "../net2Model";
import { useSimulationClock } from "../smartsim/dynamic/useSimulationClock";
import { usePrefersReducedMotion } from "../smartsim/dynamic/usePrefersReducedMotion";
import { clockProgress } from "../smartsim/dynamic/simulationClock";
import { linkGeometry, parallelOffsets, elbowEnds, r1, type Net2LinkStyle } from "./net2LinkGeometry";
import "./net2.css";

// Phase 20C — the networkTopology@2 diagram (original ExamBank artwork: no third-party device icons or branding). A responsive inline SVG
// drawn from the CANONICAL config only: six device kinds, links with their exact ports, down links dashed, wireless associations as dotted
// arcs, the selected device highlighted. Selection by pointer is a convenience; the hosts always render a keyboard device list next to it.
// Dragging exists only in the AUTHORING editor (`editable`); the student diagram has no drag, no draggable attribute and no structure edit.
const W = 1000, H = 640, PAD_X = 70, PAD_Y = 60;
const px = (x: number) => PAD_X + x * (W - 2 * PAD_X);
const py = (y: number) => PAD_Y + y * (H - 2 * PAD_Y - 60);
const clamp01 = (n: number) => Math.min(1, Math.max(0, Math.round(n * 1000) / 1000));

function Glyph({ kind }: { kind: Net2Device["kind"] }) {
  switch (kind as string) {
    // N2 — the network lab's hub (a lab-only kind): a flat box with plain ports, no arrows (it only repeats)
    case "hub": return (<><rect className="net2-shape" x={-50} y={-22} width={100} height={44} rx={6} /><path className="net2-glyph" d="M-34 0h68M-26-8v16M-9-8v16M9-8v16M26-8v16" /></>);
    case "router": return (<><circle className="net2-shape" r={38} /><path className="net2-glyph" d="M-20 0h40M0-20v40M14-6l6 6-6 6M-14-6l-6 6 6 6M-6-14l6-6 6 6M-6 14l6 6 6-6" /></>);
    case "switch": return (<><rect className="net2-shape" x={-50} y={-28} width={100} height={56} rx={10} /><path className="net2-glyph" d="M-30-8h56l-8-7M30 8h-56l8 7" /></>);
    case "ap": return (<><rect className="net2-shape" x={-36} y={-6} width={72} height={30} rx={8} /><path className="net2-glyph" d="M-14-16a20 20 0 0 1 28 0M-24-26a34 34 0 0 1 48 0M0 4v6" /></>);
    case "laptop": return (<><rect className="net2-shape" x={-34} y={-30} width={68} height={42} rx={5} /><path className="net2-glyph" d="M-46 22h92l-8-10h-76z" /></>);
    case "server": return (<><rect className="net2-shape" x={-28} y={-40} width={56} height={76} rx={6} /><path className="net2-glyph" d="M-16-24h32M-16-10h32M-16 4h32M10 22h4" /></>);
    default: return (<><rect className="net2-shape" x={-40} y={-34} width={80} height={52} rx={6} /><path className="net2-glyph" d="M0 18v10M-18 30h36" /></>);
  }
}

// Phase 20E — the TRANSIENT flow overlay: the engine's own hops of the last ping / tracert (computed by net2Flow from the operational engine,
// never here) drawn as a straight polyline through the hop device centres. Consecutive hops are joined straight even when they are not
// cabled to each other: a wireless host's frames cross its access point, which the engine's switch trail does not list (the AP is a
// transparent bridge), so the line goes host → first switch directly. A moving dot travels the path driven by the presentation clock
// (0.5 s per hop, ONE frame loop, autoplay); under reduced motion the static path is shown with no frame loop and no dot. A failed flow
// is drawn up to the last device the engine reached, with a failure marker there — never as a success. Presentation only: nothing here
// decides reachability, and the overlay is remounted (fresh clock) for every new flow by its `id`.
export type Net2DiagramFlow = { id: number; ok: boolean; hops: readonly string[] };
const FLOW_SECONDS_PER_HOP = 0.5;
type Pt = { x: number; y: number };
function FlowOverlay({ ok, hops, points }: { ok: boolean; hops: readonly string[]; points: readonly Pt[] }) {
  const reduced = usePrefersReducedMotion();
  const segments = Math.max(0, points.length - 1);
  const clock = useSimulationClock(segments * FLOW_SECONDS_PER_HOP, { autoPlay: true, reducedMotion: reduced, resumeOnVisible: true });
  const { pause } = clock;
  useEffect(() => { if (reduced) pause(); }, [reduced, pause]);
  const progress = reduced ? 1 : clockProgress(clock.state);
  const at = progress * segments, i = Math.min(Math.floor(at), Math.max(0, segments - 1)), f = segments ? at - i : 0;
  const a = points[i], b = points[Math.min(i + 1, points.length - 1)];
  const dot = a && b ? { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f } : undefined;
  const line = (ps: readonly Pt[]) => ps.map(p => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");
  const last = points[points.length - 1];
  return (
    <g className={"dyn-flow " + (ok ? "is-ok" : "is-failed")} data-testid="net2-flow" data-ok={ok ? "true" : "false"} data-hops={hops.join(" ")} aria-hidden="true" pointerEvents="none">
      {segments > 0 && <polyline className="dyn-flow-path" points={line(points)} />}
      {segments > 0 && !reduced && dot && <polyline className="dyn-flow-done" points={line([...points.slice(0, i + 1), dot])} />}
      {segments > 0 && !reduced && dot && <circle className="dyn-flow-dot" data-testid="net2-flow-dot" r={13} cx={dot.x.toFixed(1)} cy={dot.y.toFixed(1)} />}
      {ok && last && <circle className="dyn-flow-end" r={56} cx={last.x} cy={last.y} />}
      {!ok && last && (
        <g className="dyn-flow-fail" data-testid="net2-flow-fail" transform={"translate(" + last.x + " " + (last.y - 52) + ")"}>
          <circle r={20} /><path d="M-9-9L9 9M9-9L-9 9" />
        </g>
      )}
    </g>
  );
}

// N3 (docs/enterprise-network-lab-tool-design.md §13) — the network LAB's drawing options (opt-in; the exam and authoring diagrams pass none
// of them and draw exactly as before): a cable style (straight, right-angled or curved, following a dragged device live), parallel cables
// between the same two devices spread apart, port labels placed just outside each device with a halo, the cable's type as a class, and
// a CONNECT handle on a device — dragged onto another device it asks the host to connect them (the host chooses the ports).
/** Where a connection was dropped, relative to the diagram's box (px), so the host can open its port chooser there. */
export type { Net2LinkStyle } from "./net2LinkGeometry";
export type Net2DropPoint = { x: number; y: number; width: number; height: number };

export type Net2DiagramProps = {
  config: Net2Config;
  title: string;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  linkDown?: (link: Net2Link) => boolean;
  /** Wireless associations to draw (host id → AP id). */
  wireless?: readonly { host: string; ap: string }[];
  editable?: boolean;
  onMove?: (id: string, x: number, y: number) => void;
  testId?: string;
  /** The transient flow of the last ping / tracert (presentation only; never stored). */
  flow?: Net2DiagramFlow | null;
  /** N3 — the lab's cable drawing (omitted: the original straight lines). */
  linkStyle?: Net2LinkStyle;
  /** N3 — a cable's type, drawn as a class (`is-<kind>`) and a `data-cable` attribute. */
  linkKind?: (link: Net2Link) => string;
  /** N3 — a cable's tooltip. */
  linkTitle?: (link: Net2Link) => string;
  /** N3 — a device offers the connect handle (it has a free port) and can receive a dropped connection. */
  canConnect?: (id: string) => boolean;
  /** N3 — a connection dragged from `from`'s handle and dropped on `to`. */
  onConnect?: (from: string, to: string, at: Net2DropPoint | null) => void;
  /** N4 — a cable can be picked on the diagram (a wide invisible hit line along it); the picked one is highlighted. */
  selectedLinkId?: string | null;
  onSelectLink?: (id: string) => void;
  /** N4 — a click on the empty diagram (to drop a selection). */
  onBackground?: () => void;
  /** N4 — a status light at each end of every cable: green while the link is up, red while it is down (`linkDown`). */
  portLights?: boolean;
};

export default function Net2Diagram({ config, title, selectedId, onSelect, linkDown, wireless, editable, onMove, testId, flow, linkStyle, linkKind, linkTitle, canConnect, onConnect, selectedLinkId, onSelectLink, onBackground, portLights }: Net2DiagramProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  // N3 — a connection being dragged from a device's handle: the pointer (diagram units) and the device under it
  const [wire, setWire] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null);
  const byId = new Map(config.devices.map(d => [d.id, d]));
  const pos = (d: Net2Device) => (drag && drag.id === d.id ? { x: drag.x, y: drag.y } : { x: d.x, y: d.y });
  const toSvg = (e: ReactPointerEvent) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const toUnit = (e: ReactPointerEvent) => {
    const s = toSvg(e);
    return s ? { x: clamp01((s.x - PAD_X) / (W - 2 * PAD_X)), y: clamp01((s.y - PAD_Y) / (H - 2 * PAD_Y - 60)) } : null;
  };
  const connecting = !!(editable && onConnect);
  /** The device a dropped connection lands on: the nearest other device (that can take a cable) within reach of the pointer. */
  const targetAt = (p: { x: number; y: number }, from: string): string | null => {
    let best: string | null = null, bestD = 86;
    for (const d of config.devices) {
      if (d.id === from || (canConnect && !canConnect(d.id))) continue;
      const q = pos(d), dist = Math.hypot(px(q.x) - p.x, py(q.y) + 8 - p.y);
      if (dist < bestD) { best = d.id; bestD = dist; }
    }
    return best;
  };
  const offsets = linkStyle ? parallelOffsets(config.links) : null;
  const fan = linkStyle === "elbow" ? elbowEnds(config.links, id => { const d = byId.get(id); if (!d) return undefined; const q = pos(d); return { x: px(q.x), y: py(q.y) }; }) : null;
  return (
    <div className="net2-diagram" data-testid={testId ?? "net2-diagram"} ref={boxRef}>
      <svg ref={svgRef} viewBox={"0 0 " + W + " " + H} role="img" aria-label={title} className={linkStyle ? "is-styled" : undefined} data-link-style={linkStyle}
        onPointerMove={editable ? e => {
          if (wire) { const s = toSvg(e); if (s) setWire({ from: wire.from, ...s, over: targetAt(s, wire.from) }); return; }
          if (!drag) return; const u = toUnit(e); if (u) setDrag({ id: drag.id, ...u, moved: drag.moved || u.x !== drag.x || u.y !== drag.y });
        } : undefined}
        onPointerUp={editable ? e => {
          if (wire) {
            const s = toSvg(e), over = s ? targetAt(s, wire.from) : wire.over, r = boxRef.current?.getBoundingClientRect();
            setWire(null);
            if (over && onConnect) onConnect(wire.from, over, r && r.width ? { x: e.clientX - r.left, y: e.clientY - r.top, width: r.width, height: r.height } : null);
            return;
          }
          // a click without a move is a selection, not a move (nothing to save)
          if (drag && drag.moved && onMove) onMove(drag.id, drag.x, drag.y);
          setDrag(null);
        } : undefined}
        onPointerLeave={editable ? () => { setDrag(null); setWire(null); } : undefined}
        onClick={onBackground ? e => { if (e.target === e.currentTarget) onBackground(); } : undefined}>
        {config.links.map(l => {
          const a = byId.get(l.a.deviceId), b = byId.get(l.b.deviceId);
          if (!a || !b) return null;
          const pa = pos(a), pb = pos(b);
          const ax = px(pa.x), ay = py(pa.y), bx = px(pb.x), by = py(pb.y);
          const down = linkDown ? linkDown(l) : false;
          const kind = linkKind?.(l);
          if (linkStyle) {
            const g = linkGeometry({ x: ax, y: ay }, { x: bx, y: by }, linkStyle, offsets?.get(l.id) ?? 0, fan?.get(l.id));
            return (
              <g key={l.id} data-link-id={l.id} data-down={down ? "true" : "false"} data-cable={kind} className={selectedLinkId === l.id ? "is-picked" : undefined}>
                {linkTitle && <title>{linkTitle(l)}</title>}
                {selectedLinkId === l.id && <path className="net2-link-pick" d={g.d} fill="none" />}
                <path className={"net2-link" + (kind ? " is-" + kind : "") + (down ? " is-down" : "")} d={g.d} fill="none" />
                {onSelectLink && <path className="net2-link-hit" data-testid={"net2-link-hit-" + l.id} d={g.d} fill="none" onClick={e => { e.stopPropagation(); onSelectLink(l.id); }} />}
                {portLights && ([["a", g.ea], ["b", g.eb]] as const).map(([side, p]) => (
                  <circle key={side} className={"net2-light " + (down ? "is-down" : "is-up")} data-light={side} data-up={down ? "false" : "true"} cx={r1(p.x)} cy={r1(p.y)} r={7} pointerEvents="none" />
                ))}
                <text className="net2-port" x={r1(g.la.x)} y={r1(g.la.y + 5)} textAnchor="middle">{l.a.port}</text>
                <text className="net2-port" x={r1(g.lb.x)} y={r1(g.lb.y + 5)} textAnchor="middle">{l.b.port}</text>
              </g>
            );
          }
          const at = (t: number) => ({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
          const la = at(0.24), lb = at(0.76);
          return (
            <g key={l.id} data-link-id={l.id} data-down={down ? "true" : "false"}>
              <line className={"net2-link" + (down ? " is-down" : "")} x1={ax} y1={ay} x2={bx} y2={by} />
              <text className="net2-port" x={la.x} y={la.y - 8} textAnchor="middle">{l.a.port}</text>
              <text className="net2-port" x={lb.x} y={lb.y - 8} textAnchor="middle">{l.b.port}</text>
            </g>
          );
        })}
        {(wireless ?? []).map(w => {
          const h = byId.get(w.host), a = byId.get(w.ap);
          if (!h || !a) return null;
          return <line key={"w" + w.host} className="net2-wifi" x1={px(pos(h).x)} y1={py(pos(h).y)} x2={px(pos(a).x)} y2={py(pos(a).y)} data-wifi={w.host} />;
        })}
        {config.devices.map(d => {
          const p = pos(d);
          const handle = connecting && (!canConnect || canConnect(d.id));
          return (
            <g key={d.id} className={"net2-node" + (selectedId === d.id ? " is-selected" : "") + (editable ? " is-movable" : "") + (wire?.over === d.id ? " is-target" : "") + (wire?.from === d.id ? " is-source" : "")}
              data-kind={d.kind} data-device-id={d.id}
              transform={"translate(" + px(p.x) + " " + py(p.y) + ")"} onClick={() => onSelect?.(d.id)}
              onPointerDown={editable ? e => { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); setDrag({ id: d.id, x: d.x, y: d.y, moved: false }); } : undefined}>
              <rect className="net2-halo" x={-62} y={-52} width={124} height={122} rx={16} />
              <Glyph kind={d.kind} />
              <text y={62} textAnchor="middle">{d.label}</text>
              {handle && (
                <g className="net2-connect" data-handle="connect" data-testid={"net2-connect-" + d.id} transform="translate(54 -44)"
                  onClick={e => e.stopPropagation()}
                  onPointerDown={e => {
                    e.stopPropagation();
                    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                    const s = toSvg(e);
                    setDrag(null);
                    setWire({ from: d.id, x: s?.x ?? px(p.x), y: s?.y ?? py(p.y), over: null });
                  }}>
                  <title>اسحب إلى جهاز آخر لتوصيل كابل</title>
                  <circle className="net2-connect-hit" r={24} />
                  <circle className="net2-connect-dot" r={12} />
                  <path className="net2-connect-plus" d="M-6 0h12M0-6v12" />
                </g>
              )}
            </g>
          );
        })}
        {wire && (() => {
          const f = byId.get(wire.from), t = wire.over ? byId.get(wire.over) : undefined;
          if (!f) return null;
          const end = t ? { x: px(pos(t).x), y: py(pos(t).y) } : { x: wire.x, y: wire.y };
          return <line className={"net2-wire" + (t ? " is-snapped" : "")} data-testid="net2-wire" x1={px(pos(f).x)} y1={py(pos(f).y)} x2={end.x} y2={end.y} pointerEvents="none" />;
        })()}
        {flow && <FlowOverlay key={flow.id} ok={flow.ok} hops={flow.hops} points={flow.hops.flatMap(id => { const d = byId.get(id); return d ? [{ x: px(pos(d).x), y: py(pos(d).y) }] : []; })} />}
      </svg>
    </div>
  );
}
