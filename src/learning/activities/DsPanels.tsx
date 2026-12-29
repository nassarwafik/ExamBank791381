import { layoutBst, treeHeight, treeLeaves, treeSize, type DsPanel } from "./ds";
import { ChainDrawing, QueueDrawing, StackDrawing, TreeDrawing } from "./DsDraw";

// The panels of a drawing written as data — the ds-figure activity's, and (DS2) «المبنى بعد التنفيذ» of a solution window.
function Panel({ p }: { p: DsPanel }) {
  if (p.kind === "stack" || p.kind === "queue") return p.kind === "stack" ? <StackDrawing items={p.items} /> : <QueueDrawing items={p.items} />;
  if (p.kind === "chain") return <ChainDrawing cells={p.items.map((v, i) => ({ key: i, v, hi: p.hi.includes(i), labels: p.pointers.filter(q => q[1] === i).map(q => ({ name: q[0] })) }))} />;
  const laid = layoutBst(p.tree);
  return (
    <>
      <TreeDrawing levels cells={laid.map(n => ({ key: n.node.key, v: n.node.v, x: n.x, depth: n.depth, parent: n.parent, hi: p.hi.includes(n.node.key), labels: p.pointers.filter(q => q[1] === n.node.key).map(q => ({ name: q[0] })) }))} />
      {p.facts && p.tree && (
        <ul className="learning-ds-facts">
          <li>الجذر: <span dir="ltr">{p.tree.v}</span></li>
          <li>الأوراق: <span dir="ltr">{treeLeaves(p.tree).map(n => n.v).join(" ، ")}</span></li>
          <li>الارتفاع: <span dir="ltr">{treeHeight(p.tree)}</span></li>
          <li>عدد الخلايا: <span dir="ltr">{treeSize(p.tree)}</span></li>
        </ul>
      )}
    </>
  );
}

/** The panels side by side (wrapping), each with its caption. */
export default function Panels({ panels }: { panels: DsPanel[] }) {
  return (
    <div className="learning-ds learning-ds-figure">
      {panels.map((p, i) => (
        <figure key={i} className="learning-ds-panel">
          <Panel p={p} />
          {p.label && <figcaption className="learning-ds-caption">{p.label}</figcaption>}
        </figure>
      ))}
    </div>
  );
}
