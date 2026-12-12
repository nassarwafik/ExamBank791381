import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import StudentToolDock from "../src/studentTools/StudentToolDock";
import { courseStudentTools } from "../src/studentTools/courseTools";
import { LabImageContext, teacherLabImageReader } from "../src/studentTools/labImageContext";
import "../src/design-tokens.css";
import "../src/design-tokens-dark.css";
import "../src/fonts.css";
import "../src/index.css";
import { initThemePreference } from "../src/ui/themePreference";

// AUTO-S7 (§33) — as src/main.tsx: the dark value of every token, and the device's stored «المظهر» on <html data-theme>. The page is light
// unless the check stores the dark choice before it opens (the app's own key), so every measure can be taken in both looks.
initThemePreference();

// AUTO-A4 — the real-browser harness of «مختبر الآلات»: the 899271 book's own tool bar (its built-in tool set), on an RTL page with a
// little text behind it, exactly as the reader mounts it. Driven by scripts/check-automata-lab-browser.mjs; never shipped.
// AUTO-J1 (§34) — the reader mounts the bar as a BOOK's (`labHandoff`): the lab then has «ملف». With `?exam` in the address the bar is
// mounted as an exam page mounts it (no `labHandoff`), so the check can see that the same lab there has no «ملف».
// AUTO-I1 (docs/enterprise-automata-image-i1.md) — with `?teacher` the bar is mounted under a reader of pictures, as the TEACHER's book
// reader mounts it (the app's own reader; the check answers /api/automaton-image itself): the lab then offers «آلة من صورة…». Without
// it the page is a student's: no reader, and the check sees that the lab offers nothing and asks nothing.
const exam = new URLSearchParams(location.search).has("exam");
const teacher = new URLSearchParams(location.search).has("teacher");
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <article style={{ maxWidth: 760, margin: "0 auto", padding: 16, lineHeight: 1.8 }}>
      <h1>الأوتومات المنتهي الحتمي</h1>
      <p>صفحة من الكتاب: افتح «الأدوات» ثم «مختبر الآلات».</p>
    </article>
    <LabImageContext.Provider value={teacher ? teacherLabImageReader({ "x-builder-token": "harness-session" }) : null}>
      <StudentToolDock studentTools={courseStudentTools("899271")} labHandoff={!exam} />
    </LabImageContext.Provider>
  </StrictMode>
);
