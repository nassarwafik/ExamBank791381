import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// RB1 (OP-14) — governance check of the web rollback runbook: it fails if the runbook loses a required section, the safe rollback
// commands, the production refusal of the drill tool or the drill and its records; and if a forbidden step (force push, a manual
// deploy path) is ever written into it as a step. Also checks the cross-links from the Runner guide, the restore drill and the README.

const repo = path.resolve(import.meta.dirname, "..");
const read = rel => fs.readFileSync(path.join(repo, rel), "utf8");
const RUNBOOK = "docs/operations-web-rollback.md";
const doc = read(RUNBOOK);
const workflow = read(".github/workflows/azure-static-web-apps-white-grass-0ce642c10.yml");

describe("the web rollback runbook", () => {
  it("keeps every required section", () => {
    for (const heading of [
      "## 0. المبدأ",
      "## 1. القرار",
      "### 1.2 من يقرر",
      "### 2.1 الخيار أ (المفضّل): طلب دمج يعكس الدمج المعيب",
      "### 2.2 الخيار ب: إعادة نشر بناء سابق معروف أنه سليم",
      "## 3. مفاتيح الإيقاف: الملجأ الأول",
      "## 4. البيانات وتوافق شكل المستندات",
      "## 5. التحقق بعد التراجع",
      "### 5.3 لا فقد إجابة ولا علامة (أداة DR1)",
      "## 6. التواصل والمحضر",
      "## 7. تمرين تراجع الويب على معاينة طلب دمج (يجريه الوكيل)",
      "### 7.2 محضر تمرين الويب",
      "### 7.3 جزء البيانات من التمرين (معلّق على المالك)",
      "## 8. تمرين تراجع المشغّل (معلّق على المالك، لم يُنفَّذ بعد)"
    ]) expect(doc, heading).toContain(heading);
  });

  it("keeps the owner as the only decider and merger, and the agent boundaries of AGENTS.md", () => {
    expect(doc).toContain("**المالك وحده** يقرر التراجع");
    expect(doc).toContain("`AGENTS.md` §2 و§11");
    expect(doc).toContain("لا يدمج أي وكيل");
  });

  it("keeps the revert commands and forbids rewriting history", () => {
    for (const cmd of ["git revert -m 1 --no-edit <إيداع-الدمج>", "git fetch origin --prune", "git restore --source=<إيداع-سليم> --staged --worktree -- .", "git revert --no-edit <Y>"]) expect(doc, cmd).toContain(cmd);
    expect(doc).toContain("**ممنوع:** `git push --force` على `main`");
    // No code block may carry a force push, a reset of main or a manual deploy.
    const blocks = [...doc.matchAll(/```(?:bash|sh)\n([\s\S]*?)```/g)].map(m => m[1]).join("\n");
    expect(blocks).not.toMatch(/--force|push -f\b|reset --hard|git rebase|swa deploy|az staticwebapp|static-web-apps-deploy|gh workflow run/);
  });

  it("states the truth about option B: the workflow has no way to redeploy an earlier build", () => {
    expect(workflow).not.toMatch(/workflow_dispatch/);
    expect(doc).toContain("**سير العمل لا يدعم إعادة نشر بناء سابق مباشرة.**");
    expect(doc).toContain("**لا يضاف مسار نشر جديد**");
  });

  it("names the off switches as the first resort and the storage-shape check", () => {
    for (const s of ["`MEMBER_INDEX_READS`", "`MEMBER_INDEX_MAINTENANCE`", "`CODING_RUNNER_ENABLED=false`", "scripts/lib/restore-verify/inventory.mjs", "**التراجع لا يلمس البيانات.**"]) expect(doc, s).toContain(s);
    // Review Fix 1 (L-3, L-4): each switch's exact meaning (unset = ON for the Runner), the index repair before trusting reads again,
    // the revert's conflicts and re-merge trap, and option B's wider shape diff.
    for (const s of ["**غيابه = مفعّل**", "docs/enterprise-h1-4-index-reads.md", "`git revert <إيداع-العكس>`", "**تعارض العكس:**", "git diff <إيداع-سليم>..origin/main", "**حالة المتصفح:**", "**انزياح في أدوات البناء**"]) expect(doc, s).toContain(s);
    expect(doc).not.toContain("كل قيمة غير القيمة المفعِّلة");
  });

  it("keeps the verification: health, the drill tool and its production refusal, and the DR1 tool", () => {
    // FU2: `--expect` now takes the app fingerprint and `--expect-full` the full one (the former "--expect <buildId>" check, split in two).
    for (const s of ["/api/health", "node scripts/rollback-drill-preview.mjs --url", "node scripts/rollback-drill-preview.mjs --dist dist", "--expect <appBuildId>", "--expect-full <buildId>", "scripts/restore-verify.mjs --original", "ترفض مضيف الإنتاج"]) expect(doc, s).toContain(s);
    for (const f of ["scripts/rollback-drill-preview.mjs", "scripts/restore-verify.mjs", "scripts/production-health-check.mjs"]) expect(fs.existsSync(path.join(repo, f)), f).toBe(true);
  });

  it("keeps the preview drill X → Y → X, its marker that never ships, and the three record templates", () => {
    expect(doc).toContain("`public/rollback-drill.txt`");
    expect(doc).toContain("**رأس الطلب النهائي لا يحويه**");
    expect(doc).toContain("git ls-tree HEAD public/rollback-drill.txt");
    for (const t of ["محضر تراجع تطبيق الويب", "محضر تمرين تراجع الويب (RB1)", "محضر تمرين تراجع المشغّل (RB1)"]) expect(doc, t).toContain(t);
  });

  it("judges the drill on the app fingerprint, prints the full one beside it, and keeps the strict comparison (FU2)", () => {
    const s7 = doc.slice(doc.indexOf("## 7. تمرين تراجع الويب"), doc.indexOf("### 7.2 محضر تمرين الويب"));
    for (const t of ["ببصمة التطبيق\nنفسها (`appBuildId`)", "`offline-lab.json`", "`--expect-full`", "**الحكم بـ`appBuildId`:**", "**إن طابق `appBuildId` واختلف `buildId`:**", "**انزياح في أدوات البناء**"]) expect(s7, t).toContain(t);
    for (const step of ["سجّل `appBuildId` باسم X", "سجّل `appBuildId` باسم Y", "رمز 0 (`MATCH: appBuildId`)"]) expect(s7, step).toContain(step);
    expect(s7).not.toMatch(/سجّل `buildId` باسم/);                          // the verdict is never recorded on the full id again
    // Review Fix 1 (L-1): the app id covers both pages the build emits (index.html and lab.html), and the runbook says how /lab.html is read.
    expect(s7).toContain("`index.html` و`lab.html`");
    expect(s7).toContain("`labSha256`");
    for (const t of ["أربعة ملفات", "`/lab.html`", "**بصمة سُجّلت قبل إضافة `lab.html` إليها لا تُقارن:**"]) expect(doc, t).toContain(t);
    expect(read("vite.config.ts")).toMatch(/lab: fileURLToPath\(new URL\('\.\/lab\.html'/);
    expect(read("scripts/rollback-drill-preview.mjs")).toContain('labPage: "/lab.html"');
    const record = doc.slice(doc.indexOf("محضر تمرين تراجع الويب (RB1)"), doc.indexOf("### 7.3"));
    expect(record).toContain("| appBuildId | buildId (الكامل) |");
    // The tool and the runbook agree on the flag names and on which id each compares.
    const tool = read("scripts/rollback-drill-preview.mjs");
    expect(tool).toContain('a === "--expect-full"');
    expect(tool).toMatch(/expect\.kind === "full" \? fp\.buildId : fp\.appBuildId/);
  });

  it("is linked from the Runner rollback guide, the restore drill and the README", () => {
    for (const f of ["runner/deploy/azure-vm/rollback.md", "docs/operations-restore-drill.md", "README.md"]) expect(read(f), f).toContain(RUNBOOK);
  });
});
