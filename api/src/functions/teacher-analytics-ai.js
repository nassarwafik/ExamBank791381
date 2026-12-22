const { app } = require("@azure/functions");
const { withCachePolicy } = require("../lib/http-cache");   // Tadris+ P10-I: JSON responses default to private, no-store
const { withAiRateLimit } = require("../lib/ai-rate-limit");   // D3: per-teacher AI rate limit at registration
const { withObservability } = require("../lib/observability");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");   // Tadris+ P3-B
const { sessionGrants } = require("../lib/access/session-grants");             // Tadris+ P7-A1
const { ASSIGNMENTS_CAPABILITY, widgetsOf, widgetDenied } = require("../lib/dashboard-widgets");
// Phase 21G.0 — teacher tenancy: analytics cover only the teacher's own classes.
const { tenantOf } = require("../lib/teacher-tenancy");
const { getContainer } = require("../lib/platform-storage");
const { computeTeacherAnalytics, AnalyticsScopeError } = require("../lib/teacher-analytics-core");
// Phase I1 — no student or class name reaches the provider: per-request codes, restored in the answer on the server.
const { createPseudonyms } = require("../lib/ai-pseudonyms");

// Same default provider (GLM via the Z.ai-compatible endpoint) already used by
// interpret-exam-request.js for teacher-facing AI features in this project.
async function createZaiClient() {
  const module = await import("openai");
  const OpenAI = module.default;
  const apiKey = process.env.ZAI_API_KEY;
  const baseURL = process.env.ZAI_BASE_URL || "https://api.z.ai/api/paas/v4";
  if (!apiKey) throw new Error("ZAI_API_KEY is not configured.");
  return new OpenAI({ apiKey, baseURL });
}

function pct(value) {
  return value === null || value === undefined ? "لا توجد بيانات كافية" : value + "%";
}

function timestamp(value) {
  if (!value) return 0;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

// Phase 8A — the prompt is built ONLY from the scoped result the dashboard shows for the same request. GLOBAL: every
// current class (the class comparison exists only here). CLASS: that class alone (no other class appears anywhere).
// STUDENT: buildStudentPrompt over the one student's records — no classmate name or figure can reach the model.
// Phase I1 — every name field goes through `names` (a placeholder, a code once sealed) and every free text through names.text().
function buildScopePrompt(data, names) {
  const k = data.kpis;
  const isClass = data.scope.mode === "class";
  const topics = data.topicAnalytics.slice(0, 8)
    .map(t => "- " + names.text(t.topic) + ": " + pct(t.average) + " (" + t.gradedQuestions + " إجابة مصححة)")
    .join("\n") || "لا توجد بيانات موضوعات كافية بعد.";
  const classes = isClass ? "" : data.classComparison
    .map(c => "- " + names.cls(c.classId, c.name) + ": المتوسط " + pct(c.average) + "، نسبة التسليم " + c.completionRate + "%")
    .join("\n") || "لا توجد بيانات صفوف كافية.";
  const followUp = data.followUp.slice(0, 10)
    .map(f => "- " + names.student(f.userId, f.displayName) + ": المعدل " + pct(f.average) + "، الأسباب: " + (f.reasons.map(names.text).join("، ") || "—"))
    .join("\n") || "لا يوجد طلاب بحاجة متابعة حاليًا.";

  return (isClass
    ? "أنت مساعد تربوي يحلل بيانات أداء صف دراسي واحد في منصة اختبارات إلكترونية اسمها Tadris+، وتقدّم نصائح عملية للمعلم باللغة العربية.\n\n" +
      "نطاق التحليل: الصف " + names.cls(data.scope.classId, data.scope.className) + " · جميع طلاب الصف\n"
    : "أنت مساعد تربوي يحلل بيانات الأداء العامة لجميع الصفوف الحالية في منصة اختبارات إلكترونية اسمها Tadris+، وتقدّم نصائح عملية للمعلم باللغة العربية.\n\n" +
      "نطاق التحليل: كل الصفوف · جميع الطلاب\n") +
    "عدد الطلاب: " + k.activeStudents + "، عدد الواجبات المنشورة: " + k.publishedAssignments + "\n" +
    "متوسط العلامات: " + pct(k.average) + "\n" +
    "نسبة التسليم: " + k.completionRate + "%\n" +
    "عدد الطلاب الذين يحتاجون متابعة: " + k.followUpStudents + "\n" +
    "اتجاه الأداء مقارنة بالواجبات السابقة: " + (k.performanceChange > 0 ? "تحسّن" : k.performanceChange < 0 ? "تراجع" : "مستقر") + " (" + k.performanceChange + "%)\n\n" +
    "أداء الموضوعات (من الأضعف إلى الأقوى):\n" + topics + "\n\n" +
    (isClass ? "" : "مقارنة الصفوف:\n" + classes + "\n\n") +
    "طلاب يحتاجون متابعة (عيّنة):\n" + followUp + "\n\n" +
    "المطلوب منك:\n" +
    "1. حدد أهم 2-3 نقاط ضعف حقيقية تستحق تدخل المعلم (مثل موضوع معيّن ضعيف، أو نمط تراجع لدى مجموعة طلاب).\n" +
    "2. اقترح إجراءات عملية ومحددة (مثال: مراجعة موضوع معيّن مع الصف قبل الواجب القادم، أو إنشاء امتحان قصير يركّز على موضوع ضعيف).\n" +
    "3. اذكر نقطة إيجابية واحدة على الأقل إن وُجدت لتحفيز المعلم.\n" +
    "اكتب الرد كفقرات قصيرة واضحة بالعربية، دون عناوين أو تنسيق برمجي، بأسلوب مباشر وعملي لا يتجاوز 200 كلمة.";
}

function buildStudentPrompt(detail, names) {
  const topics = detail.topicAnalytics.slice(0, 8)
    .map(t => "- " + names.text(t.topic) + ": " + pct(t.average))
    .join("\n") || "لا توجد بيانات موضوعات كافية بعد لهذا الطالب.";
  const trend = detail.scoreTrend.slice(-6)
    .map(p => "- " + names.text(p.title) + ": " + p.percentage + "%")
    .join("\n") || "لا توجد نتائج كافية لرسم اتجاه.";

  return "أنت مساعد تربوي يحلل أداء طالب واحد في منصة اختبارات إلكترونية اسمها Tadris+، وتقدّم نصائح شخصية للمعلم بخصوص هذا الطالب تحديدًا باللغة العربية.\n\n" +
    "اسم الطالب: " + names.student(detail.userId, detail.displayName) + "\n" +
    "الصف: " + (detail.className ? names.cls(detail.classId, detail.className) : "—") + "\n" +
    "المعدل العام: " + pct(detail.average) + "\n" +
    "عدد الواجبات المكتملة: " + detail.completed + " من " + detail.assigned + "\n" +
    "عدد الواجبات غير المسلّمة: " + detail.missing + "\n" +
    "اتجاه الأداء: " + (detail.trend === "improving" ? "تحسّن" : detail.trend === "declining" ? "تراجع" : "مستقر") + " (" + detail.trendDelta + "%)\n" +
    "آخر تسجيل دخول: " + (detail.lastLoginAt ? names.text(detail.lastLoginAt) : "لم يسجل الدخول بعد") + "\n\n" +
    "أداء الموضوعات لهذا الطالب:\n" + topics + "\n\n" +
    "تطور آخر الدرجات:\n" + trend + "\n\n" +
    "المطلوب منك:\n" +
    "1. حدد أهم نقطة ضعف أو نمط يستدعي الانتباه لدى هذا الطالب تحديدًا (موضوع معيّن، تراجع، غياب عن الدخول...).\n" +
    "2. اقترح للمعلم إجراءً عمليًا محددًا لمساعدة هذا الطالب (مراجعة فردية لموضوع معيّن، تمرين إضافي، متابعة حضور...).\n" +
    "3. اذكر نقطة قوة واحدة لدى الطالب إن وُجدت.\n" +
    "اكتب الرد كفقرات قصيرة واضحة بالعربية، بأسلوب مباشر وعملي، لا يتجاوز 150 كلمة.";
}

// `deps` is an optional dependency-injection seam for unit tests (production passes nothing, so the real
// implementations are used); `obs` is the request context withObservability passes as the third argument.
// Neither changes runtime behavior.
async function handler(request, deps = {}, obs = null) {
    try {
      const auth = (await requireTeacherSession(request, deps));
      if (!auth.ok) return auth.response;
      const capabilityDenial = await requireCapability(auth, "teacher-analytics-ai.js", "*", deps, obs);   // Tadris+ P3-B
      if (capabilityDenial) return capabilityDenial;
      // Tadris+ P7-A1 — the analysis describes assignment results: without assignments.assignment.view (while the owner enforces
      // access) there is nothing the teacher may see to analyse, so it is refused before any read and before the model is called.
      const grants = await sessionGrants(auth.user, deps, obs);
      if (!grants.ok) return grants.response;
      if (!grants.has(ASSIGNMENTS_CAPABILITY)) return { status: 403, headers: { "Cache-Control": "no-store" }, jsonBody: { ok: false, code: "CAPABILITY_DENIED", error: "هذه الأداة غير مفعّلة لحسابك. تواصل مع إدارة المنصة.", capability: ASSIGNMENTS_CAPABILITY } };
      // Tadris+ P7-A2 — and the owner's widget choice: no «ملخص العلامات» → no analysis; the prompt holds only the visible sections.
      const widgets = widgetsOf("analytics", grants), shows = id => widgets.includes(id);
      if (!shows("scores.overview")) return widgetDenied("scores.overview");

      let body = {};
      try { body = await request.json(); } catch { body = {}; }
      const classId = String(body?.classId || "").trim();
      const studentId = String(body?.studentId || "").trim();
      const fromMs = timestamp(body?.from);
      const toMs = timestamp(body?.to);

      // Phase 8A: the server RECOMPUTES the requested scope with the same authority as the dashboard (a mismatched or
      // unknown student is rejected there) — the browser never sends analytics figures, only the scope selectors.
      const container = deps.container || (deps.getContainer || getContainer)();
      const data = await computeTeacherAnalytics(container, { classId, studentId, fromMs, toMs, tenant: tenantOf(auth.user), shows });
      const mode = data.scope.mode;
      if (mode === "student" && !data.studentDetail) {
        return { status: 404, jsonBody: { ok: false, error: "لا توجد بيانات كافية لهذا الطالب ضمن هذا النطاق." } };
      }
      // Phase I1 — the codes follow the existing order: the analysed student (or the follow-up list) first, then the scope's roster;
      // the scope's class (or the comparison) first, then the teacher's classes. Every known name is searched in the free text.
      const detail = data.studentDetail;
      const names = createPseudonyms({
        students: [...(mode === "student" ? [detail] : data.followUp.slice(0, 10)), ...data.students].map(s => ({ key: s.userId, name: s.displayName })),
        classes: [...(mode === "student" ? [{ classId: detail.classId, name: detail.className }] : mode === "class" ? [{ classId: data.scope.classId, name: data.scope.className }] : data.classComparison), ...data.classes]
          .map(c => ({ key: c.classId, name: c.name }))
      });
      const sealed = names.seal(mode === "student" ? buildStudentPrompt(detail, names) : buildScopePrompt(data, names));

      const zai = await (deps.createAiClient || createZaiClient)();
      const model = process.env.ZAI_MODEL || "glm-5.3-flash";
      const response = await zai.chat.completions.create({
        model,
        messages: [
          { role: "system", content: "أنت مساعد تربوي محترف، ردودك مباشرة وعملية وباللغة العربية الفصحى فقط، بدون أي تنسيق Markdown أو JSON. أسماء الطلاب والصفوف في البيانات مستبدلة برموز بين «»؛ عند الإشارة إلى طالب أو صف اكتب رمزه كما ورد تمامًا." },
          { role: "user", content: sealed.text }
        ],
        temperature: 0.4,
        max_tokens: 700
      });

      const advice = response?.choices?.[0]?.message?.content;
      if (!advice) throw new Error("AI returned no content.");

      return {
        status: 200,
        jsonBody: { ok: true, advice: sealed.restore(String(advice)).trim(), scope: { mode, classId: data.scope.classId, studentId: data.scope.studentId } }
      };
    } catch (e) {
      if (e instanceof AnalyticsScopeError) return { status: e.httpStatus, jsonBody: { ok: false, error: e.message } };
      obs?.logError("teacher.analyticsAi.error", e);
      return {
        status: 500,
        jsonBody: { ok: false, error: "تعذر إجراء التحليل الذكي حاليًا." }
      };
    }
}

app.http("teacherAnalyticsAi", { methods: ["POST"], authLevel: "anonymous", route: "teacher-analytics-ai", handler: withCachePolicy(withAiRateLimit("teacher-analytics-ai", "ai-general", withObservability("teacher-analytics-ai", handler))) });
module.exports = { handler };
