import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import StudentToolDock from "../src/studentTools/StudentToolDock";
import { courseStudentTools } from "../src/studentTools/courseTools";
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
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <article style={{ maxWidth: 760, margin: "0 auto", padding: 16, lineHeight: 1.8 }}>
      <h1>الأوتومات المنتهي الحتمي</h1>
      <p>صفحة من الكتاب: افتح «الأدوات» ثم «مختبر الآلات».</p>
    </article>
    <StudentToolDock studentTools={courseStudentTools("899271")} />
  </StrictMode>
);
