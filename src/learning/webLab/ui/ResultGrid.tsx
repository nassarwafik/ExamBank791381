/** WL — a result as a grid (left-to-right, like a query window): header, rows, NULL shown as NULL, numbers to the right. */
type Props = { columns: string[]; rows: string[][]; numeric?: boolean[]; caption: string; max?: number; total?: number };

export default function ResultGrid({ columns, rows, numeric, caption, max = 100, total }: Props) {
  const count = total ?? rows.length;
  const shown = rows.slice(0, max);
  return (
    <div className="weblab-result">
      <p className="weblab-result-caption">{caption} — {count === 0 ? "لا صفوف" : count === 1 ? "صف واحد" : count === 2 ? "صفّان" : count + (count <= 10 ? " صفوف" : " صفًّا")}{shown.length < count ? " (المعروض أول " + shown.length + ")" : ""}</p>
      <div className="weblab-gridwrap" tabIndex={0} role="group" aria-label={caption}>
        <table className="weblab-grid">
          <thead><tr><th className="weblab-rownum" scope="col">#</th>{columns.map((c, i) => <th key={i} scope="col" dir="auto">{c || "(No column name)"}</th>)}</tr></thead>
          <tbody>
            {shown.map((row, r) => (
              <tr key={r}><td className="weblab-rownum">{r + 1}</td>{row.map((v, i) => <td key={i} dir="auto" data-num={numeric?.[i] ? "true" : undefined} data-null={v === "NULL" ? "true" : undefined}>{v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
