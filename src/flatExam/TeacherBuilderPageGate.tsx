// H2-5 (docs/enterprise-h2-5-page-components.md) — the builder page is a LAZY chunk outside the initial graph. Once its preload is done it is
// rendered DIRECTLY: no Suspense, no fallback, as when App imported it. Otherwise the lazy path shows the status line of every teacher page and
// keeps the one-shot stale-chunk recovery. Chosen once per visit, so the page never remounts under the teacher (see ../shell/TeacherAppShellGate).
import { createElement, lazy, Suspense, useState } from "react";
import { lazyWithRetry } from "../lazyWithRetry";
import { loadedBuilderPage, type TeacherBuilderPageProps } from "./builderPagePreload";

const TeacherBuilderPage = lazy(lazyWithRetry(() => import("./TeacherBuilderPage"), "teacher-builder-page"));

export default function TeacherBuilderPageGate(props: TeacherBuilderPageProps) {
  const [ready] = useState(loadedBuilderPage);
  if (ready) return createElement(ready, props);
  return (
    <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}>
      <TeacherBuilderPage {...props} />
    </Suspense>
  );
}
