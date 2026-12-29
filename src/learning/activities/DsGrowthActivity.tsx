import { useMemo, useState } from "react";
import { codeLine } from "./codeLine";
import type { LearningActivityProps } from "./engine";
import { digits, niceTop, ratio, readGrowth, type Growth } from "./dsGrowth";
import { Marked } from "./DsDraw";

/**
 * DS2 (docs/enterprise-ds2-visualizers.md) — `simulation / ds-growth / v1`: «منحنيات النموّ». The number of operations of up to four
 * programs against n: the curves, the table, a slider that reads one n, which programs show, and the programs themselves.
 * Data only (dsGrowth.ts): the counts were printed by the programs shown. A line has its colour, its dash, its marker and its name — never
 * the colour alone. No timers, no network, nothing stored.
 */
const DASH = ["", "7 4", "2 4", "10 3 2 3"];
const W = 560, H = 300, L = 64, R = 18, T = 16, B = 44;

export default function DsGrowthActivity({ block, commands, emit }: LearningActivityProps) {
  const cfg = useMemo(() => readGrowth(block.config), [block.config]);
  if (!cfg) return <p className="learning-trace-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  return <Curves key={commands.reset} cfg={cfg} onPick={n => emit({ type: "interaction", activityId: block.id, name: "growth-n", detail: { n } })} />;
}

function Marker({ k, x, y, r = 4.5 }: { k: number; x: number; y: number; r?: number }) {
  const cls = "ds-growth-dot is-s" + k;
  if (k === 1) return <rect className={cls} x={x - r} y={y - r} width={2 * r} height={2 * r} />;
  if (k === 2) return <path className={cls} d={`M${x} ${y - r - 1} L${x + r + 1} ${y + r} L${x - r - 1} ${y + r} Z`} />;
  if (k === 3) return <path className={cls} d={`M${x} ${y - r - 1} L${x + r + 1} ${y} L${x} ${y + r + 1} L${x - r - 1} ${y} Z`} />;
  return <circle className={cls} cx={x} cy={y} r={r} />;
}

function Curves({ cfg, onPick }: { cfg: Growth; onPick: (n: number) => void }) {
  const [shown, setShown] = useState<boolean[]>(() => cfg.series.map(() => true));
  const [i, setI] = useState(cfg.ns.length - 1);
  const [upto, setUpto] = useState(cfg.ns.length - 1);
  const on = cfg.series.map((s, k) => ({ s, k })).filter(({ k }) => shown[k]);
  const nMax = cfg.ns[upto];
  const yTop = niceTop(Math.max(1, ...on.flatMap(({ s }) => s.counts.slice(0, upto + 1))));
  const x = (n: number) => L + ((W - L - R) * n) / nMax, y = (v: number) => H - B - ((H - T - B) * v) / yTop;
  const at = Math.min(i, upto);
  const say = cfg.what + " حتى n = " + nMax + ". " + on.map(({ s }) => s.name + " (" + s.order + "): " + digits(s.counts[upto])).join("؛ ");
  const pick = (to: number) => { setI(to); onPick(cfg.ns[to]); };
  const half = cfg.ns.indexOf(cfg.ns[at] / 2);
  return (
    <div className="learning-ds ds-growth">
      <div className="ds-growth-legend" role="group" aria-label="البرامج المعروضة">
        {cfg.series.map((s, k) => (
          <label key={k} className="ds-growth-key">
            <input type="checkbox" checked={shown[k]} disabled={shown[k] && on.length === 1} onChange={e => setShown(v => v.map((b, j) => (j === k ? e.target.checked : b)))} />
            <svg width="34" height="14" aria-hidden="true"><line className={"ds-growth-line is-s" + k} x1="1" y1="7" x2="33" y2="7" strokeDasharray={DASH[k]} /><Marker k={k} x={17} y={7} r={4} /></svg>
            <span><Marked text={s.name} /> <bdi dir="ltr" className="ds-growth-order">{s.order}</bdi></span>
          </label>
        ))}
      </div>
      <div className="learning-ds-canvas" dir="ltr" tabIndex={0} role="group" aria-label="المنحنيات">
        <svg className="learning-ds-svg ds-growth-svg" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={say}>
          {[0, 0.25, 0.5, 0.75, 1].map(f => (
            <g key={f}><line className="ds-growth-grid" x1={L} x2={W - R} y1={y(yTop * f)} y2={y(yTop * f)} /><text className="ds-growth-tick" x={L - 6} y={y(yTop * f) + 4} textAnchor="end">{digits(Math.round(yTop * f * 100) / 100)}</text></g>
          ))}
          {[0, 0.5, 1].map(f => <text key={f} className="ds-growth-tick" x={x(nMax * f)} y={H - B + 18} textAnchor="middle">{digits(nMax * f)}</text>)}
          <text className="ds-growth-axis" x={(L + W - R) / 2} y={H - 8} textAnchor="middle">n</text>
          <line className="ds-growth-now" x1={x(cfg.ns[at])} x2={x(cfg.ns[at])} y1={T} y2={H - B} />
          {on.map(({ s, k }) => (
            <g key={k}>
              <polyline className={"ds-growth-line is-s" + k} strokeDasharray={DASH[k]} points={cfg.ns.slice(0, upto + 1).map((n, j) => x(n) + "," + y(s.counts[j])).join(" ")} />
              <Marker k={k} x={x(cfg.ns[at])} y={y(s.counts[at])} />
            </g>
          ))}
        </svg>
      </div>
      <div className="ds-growth-controls">
        <label className="ds-growth-slide">اختر <bdi dir="ltr">n</bdi>
          <input type="range" className="learning-trace-slider" dir="ltr" min={0} max={upto} value={at} onChange={e => pick(Number(e.target.value))} aria-valuetext={"n = " + cfg.ns[at]} />
          <output><bdi dir="ltr">n = {digits(cfg.ns[at])}</bdi></output>
        </label>
        <label className="ds-growth-upto">المحور حتى
          <select value={upto} onChange={e => setUpto(Number(e.target.value))}>{cfg.ns.map((n, j) => (j >= 2 ? <option key={n} value={j}>n = {digits(n)}</option> : null))}</select>
        </label>
      </div>
      <ul className="ds-growth-read" aria-live="polite">
        {on.map(({ s, k }) => {
          const twice = half >= 0 ? ratio(s.counts[half], s.counts[at]) : null;
          return <li key={k}><Marked text={s.name} />: <bdi dir="ltr"><strong>{digits(s.counts[at])}</strong></bdi>{twice && <> · عندما تضاعف <bdi dir="ltr">n</bdi> من <bdi dir="ltr">{digits(cfg.ns[half])}</bdi> صار العدد <bdi dir="ltr">×{twice}</bdi></>}</li>;
        })}
      </ul>
      {cfg.note && <p className="learning-ds-info"><Marked text={cfg.note} /></p>}
      <details className="ds-growth-more">
        <summary>جدول القيم</summary>
        <div className="learning-ds-canvas" tabIndex={0} role="group" aria-label="جدول القيم">
          <table dir="ltr">
            <caption>{cfg.what}</caption>
            <thead><tr><th scope="col">n</th>{on.map(({ s, k }) => <th key={k} scope="col"><bdi><Marked text={s.name} /></bdi> {s.order}</th>)}</tr></thead>
            <tbody>{cfg.ns.slice(0, upto + 1).map((n, j) => <tr key={n} className={j === at ? "is-current" : undefined}><th scope="row">{digits(n)}</th>{on.map(({ s, k }) => <td key={k}>{digits(s.counts[j])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
      <details className="ds-growth-more">
        <summary>البرامج التي عدّت</summary>
        {on.map(({ s, k }) => (
          <section key={k} aria-label={s.name}>
            <h4 className="learning-trace-heading"><Marked text={s.name} /></h4>
            <ol className="learning-trace-code" dir="ltr" tabIndex={0} aria-label={"كود " + s.name}>
              {s.lines.map((l, j) => <li key={j} className="learning-trace-line"><span className="learning-trace-lineno" aria-hidden="true">{j + 1}</span><code className="learning-trace-linecode">{codeLine(l)}</code></li>)}
            </ol>
          </section>
        ))}
      </details>
    </div>
  );
}
