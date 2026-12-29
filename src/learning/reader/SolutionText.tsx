import CodeBlockView from "./CodeBlockView";
import { solutionParts } from "./solutionParts";

/**
 * CS4 (docs/enterprise-cs4-bagrut-899371b.md) — the worked program of a question, which the SERVER sends with the explanation of the page's last
 * answer (never in the page's body). Headings, short text and C# panels («نسخ الكود», «افتح في محرر C#»). It stands outside the verdict's live
 * region: a screen reader announces the verdict, and the learner reads the program in its own named region.
 */
export default function SolutionText({ text, pageId, blockId }: { text: string; pageId?: string; blockId?: string }) {
  const parts = solutionParts(text);
  return (
    <section className="learning-reader-solution" aria-label="الحل المقترح">
      {parts.map((p, i) => {
        if (p.kind === "title") return <h4 key={i}>{p.text}</h4>;
        if (p.kind === "cases") return (
          <ul key={i} className="learning-reader-cases">
            {p.rows.map(([call, gives, why], k) => <li key={k}><code dir="ltr">{call}</code><span>الناتج المتوقّع: <bdi>{gives}</bdi></span><span>{why}</span></li>)}
          </ul>
        );
        if (p.kind === "text") return <p key={i}>{p.text}</p>;
        const id = blockId + "-s" + parts.slice(0, i + 1).filter(x => x.kind === "code").length;
        return <CodeBlockView key={i} pageId={pageId} block={{ id, type: "code", origin: "teacher-enrichment", language: "csharp", dir: "ltr", code: p.text }} />;
      })}
    </section>
  );
}
