import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CodeBlock } from "../content/types";
import { typedCommands } from "./typedCommands";
import type { CodeRunTarget } from "./CSharpCodePanel";
import { commandsOnly, isCommandListing } from "./cliCommands";

// The Reader's `code` block. The established languages (cli / text / config) keep their exact code markup (<pre><code dir=ltr>); since
// BGB-A11Y (docs/enterprise-bagrut-exam-books.md §11) the wrapper that scrolls a listing wider than a phone is focusable and a named
// region (axe scrollable-region-focusable), like a book table and the C# panel below — and only while it really scrolls (review fix:
// a short listing that fits is no extra tab stop and no extra landmark; measured on every resize, focusable until measured). A C# block (899371 P1,
// docs/enterprise-899371-learning-plan.md §13) is a program panel (CSharpCodePanel.tsx: highlighting, line numbers, «نسخ الكود»),
// loaded lazily; until it arrives the same code is shown as plain text, so the book's code is never missing from the page.
const CSharpCodePanel = lazy(() => import("./CSharpCodePanel"));

/** The accessible name of a non-C# listing's region, by its language. */
const LISTING_NAME: Record<string, string> = { cli: "أوامر", config: "إعدادات", text: "نص" };

/** `pageId` (V27a): the page the block is on — with the block's id, the example's place for «افتح في محرر C#». */
export default function CodeBlockView({ block, run, pageId }: { block: CodeBlock; run?: Omit<CodeRunTarget, "blockId">; pageId?: string }) {
  if (block.language !== "csharp") return <>
    <Listing language={block.language} code={block.code} />
    {block.language === "cli" && block.origin === "teacher-enrichment" && isCommandListing(block.code) && <CopyCommands code={block.code} />}
  </>;
  return <Suspense fallback={<PlainCSharpCode code={block.code} />}><CSharpCodePanel code={block.code} run={run ? { ...run, blockId: block.id } : undefined} place={pageId ? { pageId, blockId: block.id } : undefined} /></Suspense>;
}

/** The C# code as plain text, shown until the panel arrives. Like the panel, it scrolls sideways on a phone, so it is focusable and
 *  named for the keyboard (axe scrollable-region-focusable, plan §18). */
export function PlainCSharpCode({ code }: { code: string }) {
  return (
    <div className="learning-reader-codewrap is-csharp">
      <pre className="learning-reader-code" dir="ltr" tabIndex={0} aria-label="كود C#"><code dir="ltr" className="lang-csharp">{code}</code></pre>
    </div>
  );
}

/** A non-C# listing. Its wrapper is a keyboard tab stop and a named region while its content is wider than it (it scrolls sideways).
 *  Until the page is laid out (no width yet: first paint, a hidden page) it stays focusable — the safe side. */
function Listing({ language, code }: { language: string; code: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScrolls(!(el.clientWidth > 0 && el.scrollWidth <= el.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [code]);
  const reach = scrolls ? { tabIndex: 0, role: "region", "aria-label": LISTING_NAME[language] ?? "كود" } : {};
  const listing = (
    <div ref={ref} className="learning-reader-codewrap" {...reach}>
      <pre className="learning-reader-code"><code dir="ltr" className={"lang-" + language}>{code}</code></pre>
    </div>
  );
  const commands = language === "cli" ? typedCommands(code) : "";
  return commands ? <div className="learning-reader-cli">{listing}<CopyCommands commands={commands} /></div> : listing;
}

/** NET6 (docs/enterprise-net6a-copy-commands.md) — «نسخ الأوامر» under a command listing, for a simulator or a real device. */
function CopyCommands({ commands }: { commands: string }) {
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const copy = async () => {
    let ok = false;
    setStatus("");                                                                       // a second click is announced again
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(commands); ok = true; } } catch { ok = false; }
    setStatus(ok ? "تم نسخ الأوامر" : "تعذّر النسخ، حدّد الأوامر وانسخها يدويًا");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus(""), 4000);
  };
  return (
    <div className="learning-reader-cli-bar">
      <button type="button" className="learning-reader-cli-copy" onClick={copy}>نسخ الأوامر</button>
      {/* a polite live region without the "status" role: the page has one status message of its own (bookmarks, notes) */}
      <span className="learning-reader-cli-status" aria-live="polite">{status}</span>
    </div>
  );
}

/** SNET3 — «نسخ الأوامر» under an ADDED CLI listing: the commands alone (cliCommands.ts), announced politely. A listing of the book keeps its look. */
function CopyCommands({ code }: { code: string }) {
  const [status, setStatus] = useState("");
  const copy = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(commandsOnly(code)); ok = true; } catch { ok = false; }
    setStatus(ok ? "نُسخت الأوامر." : "تعذّر النسخ. حدّد الأوامر وانسخها.");
  };
  return (
    <p className="learning-reader-cli-copy">
      <button type="button" onClick={copy}>نسخ الأوامر</button>
      <span role="status">{status}</span>
    </p>
  );
}
