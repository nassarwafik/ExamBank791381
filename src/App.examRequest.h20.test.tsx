// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of App.tsx's EXAM REQUEST responsibility on the bank route: analysing the request, the
// filters and the availability they ask for, and creating the exam. The choice between the bank and the composer is pinned by
// App.examRouting.21i.test.tsx. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor, within } from "@testing-library/react";
import App from "./App";
import { DEFAULT_METADATA, LOAD, button, card, change, click, currentExam, deferred, installApi, json, makeExam, makePlan, makeQuestion, ok, openBuilder, resetBrowser, untilError } from "./test-setup/appHarness.h20";

beforeEach(resetBrowser);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const TOPICS = [{ code: "IPV4", name: "عنونة IPv4", parent: null }, { code: "OSPF", name: "توجيه OSPF", parent: null }, { code: "VLAN", name: "شبكات VLAN", parent: null }];
const facets = (count: number) => ({ availableCount: count, topicFacets: [{ topic: "IPV4", count: 7 }, { topic: "OSPF", count: 5 }], difficultyFacets: [], typeFacets: [] });
const panel = () => document.getElementById("exam-availability-panel") as HTMLElement;
const box = (name: RegExp) => within(panel()).getByRole<HTMLInputElement>("checkbox", { name });
const available = () => panel().querySelector(".availability-summary")?.textContent?.match(/المتوفر حاليًا:\s*(\S+)/)?.[1];
const checked = () => within(panel()).getAllByRole<HTMLInputElement>("checkbox").filter(c => c.checked).map(c => c.closest("label")?.textContent?.replace(/\s+/g, " ").trim());
const AVAILABILITY = "POST /api/exam-question-availability";

async function analyse(plan = makePlan({ topicTargets: [{ topic: "IPV4", count: 2 }, { topic: "OSPF", count: 1 }, { topic: "INVENTED", count: 1 }] }), routes = {}) {
  const api = installApi({ "POST /api/interpret-exam-request": () => ok({ plan, topics: TOPICS }), [AVAILABILITY]: () => ok(facets(12)), ...routes });
  await openBuilder(App);
  await change(document.querySelector(".prompt-card textarea"), "  امتحان شبكات من ثلاثة أسئلة  ");
  await change(document.querySelector(".model-picker select"), "qwen");
  await click(button("تحليل الطلب"));
  await waitFor(() => expect(available()).toBe("12"), LOAD);
  return api;
}

describe("H2-0 pin — analysing a request and creating the exam from the bank", () => {
  it("sends the trimmed request with the chosen model, then asks for availability with only what the plan names (an unknown topic is dropped)", async () => {
    const api = await analyse();
    expect(api.bodies("POST /api/interpret-exam-request")).toEqual([{ prompt: "امتحان شبكات من ثلاثة أسئلة", provider: "qwen" }]);
    expect(api.bodies(AVAILABILITY)).toEqual([{ selectedTopics: ["IPV4", "OSPF"], allowedDifficulties: [2, 4], allowedTypes: ["multipleChoice", "open"], preview: false }]);
    expect(checked()).toEqual(["عنونة IPv4 (7)", "توجيه OSPF (5)", "Easy-Medium", "Harder", "أمريكي", "مفتوح"]);
    const planCard = document.querySelector(".plan-card") as HTMLElement;
    expect([...planCard.querySelectorAll(".stat-box strong")].map(e => e.textContent)).toEqual(["3", "30", "2", "1"]);
    expect([...planCard.querySelectorAll(".info-chip")].map(e => e.textContent)).toEqual(["Easy: 0", "Easy-Medium: 2", "Medium: 0", "Harder: 1", "Advanced: 0", "IPV4: 2", "OSPF: 1", "INVENTED: 1"]);
  }, 30000);

  it("each filter asks again with the new selection; no topic at all is never sent and leaves nothing to create", async () => {
    const api = await analyse();
    await click(box(/شبكات VLAN/));
    await click(box(/^Medium$/));
    await click(box(/أمريكي/));
    await waitFor(() => expect(api.bodies(AVAILABILITY)).toHaveLength(4));
    expect(api.bodies(AVAILABILITY)[3]).toEqual({ selectedTopics: ["IPV4", "OSPF", "VLAN"], allowedDifficulties: [2, 4, 3], allowedTypes: ["open"], preview: false });
    for (const name of [/عنونة IPv4/, /توجيه OSPF/, /شبكات VLAN/]) await click(box(name));
    expect(api.bodies(AVAILABILITY)).toHaveLength(6);                                       // the last one emptied the topics: no request
    expect(available()).toBe("0");
    expect(panel().textContent).toContain("اختر موضوعًا واحدًا على الأقل");
    expect(button("إنشاء الامتحان").disabled).toBe(true);
  }, 30000);

  it("an older availability answer that arrives late never replaces the newer one", async () => {
    const api = await analyse();
    const slow = deferred<Response>();
    api.routes[AVAILABILITY] = () => slow.promise;
    await click(box(/شبكات VLAN/));
    expect(available()).toBe("…");
    api.routes[AVAILABILITY] = () => ok(facets(4));
    await click(box(/^Medium$/));
    await waitFor(() => expect(available()).toBe("4"));
    slow.resolve(ok(facets(99)));
    await new Promise(r => setTimeout(r, 30));
    expect(available()).toBe("4");
  }, 30000);

  it("«معاينة الأسئلة المطابقة» asks for the preview and lists it; a later filter keeps the list", async () => {
    const api = await analyse();
    api.routes[AVAILABILITY] = sent => ok({ ...facets(12), ...(sent.body.preview ? { preview: [{ id: "b1", text: "سؤال من المخزن", topic: "IPV4", difficulty: 2, type: "open" }] } : {}) });
    await click(button("معاينة الأسئلة المطابقة"));
    await waitFor(() => expect(panel().querySelectorAll(".availability-preview-item")).toHaveLength(1));
    expect(api.bodies(AVAILABILITY)[1].preview).toBe(true);
    expect(panel().querySelector(".availability-preview-item small")?.textContent).toBe("عنونة IPv4 · Easy-Medium · مفتوح");
    await click(box(/^Medium$/));
    await waitFor(() => expect(api.bodies(AVAILABILITY)).toHaveLength(3));
    expect(panel().querySelectorAll(".availability-preview-item")).toHaveLength(1);
  }, 30000);

  it("creating sends the plan with the teacher's count and filters, and opens the exam unsaved with the default details filled in", async () => {
    const plan = makePlan();
    const generated = { ...makeExam([makeQuestion("g1")], { examId: "GEN-1", title: "امتحان مولّد" }), metadata: { school: "مدرسة الخادم" } };
    const api = await analyse(plan, { "POST /api/generate-exam": () => ok({ exam: generated }), "POST /api/save-exam-artifact": () => ok({ blobName: "b", savedAt: "" }) });
    await change(panel().querySelector('input[type="number"]'), "2");
    await click(box(/توجيه OSPF/));
    await waitFor(() => expect(button("إنشاء الامتحان").disabled).toBe(false));
    await click(button("إنشاء الامتحان"));
    await waitFor(() => expect(card("g1")).toBeTruthy(), LOAD);
    expect(api.bodies("POST /api/generate-exam")).toEqual([{ plan: { ...plan, totalQuestions: 2, excludedTopics: ["OSPF", "VLAN"], allowedDifficulties: [2, 4], allowedTypes: ["multipleChoice", "open"] } }]);
    expect(document.querySelector(".save-status-line strong")?.textContent).toBe("تغييرات غير محفوظة");
    expect(await currentExam(api)).toEqual({ ...generated, metadata: { ...DEFAULT_METADATA, school: "مدرسة الخادم" } });
    api.routes["POST /api/generate-exam"] = () => json(422, { ok: false, error: "لا توجد أسئلة كافية." });
    await click(button("إنشاء الامتحان"));
    await untilError("لا توجد أسئلة كافية.");
    expect(document.getElementById("generated-exam")).toBeNull();                             // the former exam does not come back
  }, 30000);

  it("the count is kept between 1 and 40, a larger request says so, and fewer matching questions than the count block the creation", async () => {
    await analyse(makePlan({ requestedQuestionCount: 60, totalQuestions: 40 }));
    const count = () => panel().querySelector('input[type="number"]') as HTMLInputElement;
    expect(panel().querySelector(".platform-notice")?.textContent).toContain("لقد طلبت 60 سؤالًا");
    expect(count().value).toBe("40");
    expect(panel().querySelector(".platform-error")?.textContent).toContain("المتوفر (12) أقل من المعتمد (40)");
    expect(button("إنشاء الامتحان").disabled).toBe(true);
    await change(count(), "99");
    expect(count().value).toBe("40");
    await change(count(), "0");
    expect(count().value).toBe("1");
    expect(button("إنشاء الامتحان").disabled).toBe(false);
  }, 30000);

  it("a failed analysis or creation shows its message and leaves the button ready again", async () => {
    const api = await analyse(makePlan(), { "POST /api/generate-exam": () => json(422, { ok: false, error: "لا توجد أسئلة كافية." }) });
    await click(button("إنشاء الامتحان"));
    await untilError("لا توجد أسئلة كافية.");
    expect(button("إنشاء الامتحان").disabled).toBe(false);
    api.routes["POST /api/interpret-exam-request"] = () => json(500, { ok: false, error: "تعذر تحليل الطلب." });
    await click(button("تحليل الطلب"));
    await untilError("تعذر تحليل الطلب.");
    expect(panel()).toBeNull();                                                              // the former plan is not kept
    expect(button("تحليل الطلب").disabled).toBe(false);
  }, 30000);
});
