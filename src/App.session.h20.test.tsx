// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of App.tsx's SESSION responsibility: the sign-in form, what it stores, the headers of the
// teacher's requests, how a failed request is worded, and what each way out of a session clears. The boot probe is pinned by
// AppSessionBoot.test.tsx and the student's isolation by AppStudentLogin.test.tsx; this file adds what they leave open before H2-2 moves the
// session into useTeacherSession. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { LOAD, TOKEN, builderError, button, card, change, click, html, installApi, json, makeExam, makeQuestion, ok, openBuilder, openFlatExam, resetBrowser, storeTeacherSession, untilError } from "./test-setup/appHarness.h20";

beforeEach(resetBrowser);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const form = () => document.querySelector("form.auth-form") as HTMLFormElement;
const code = () => document.querySelector('input[autocomplete="username"]') as HTMLInputElement;
const pass = () => document.querySelector('input[type="password"]') as HTMLInputElement;
const loginError = () => document.getElementById("auth-login-error")?.textContent ?? null;
const session = () => ["examBankBuilderToken", "examBankSessionRole", "examBankSessionDisplayName"].map(k => sessionStorage.getItem(k));
async function signIn(userCode: string, password: string) {
  await change(code(), userCode);
  await change(pass(), password);
  await act(async () => { fireEvent.submit(form()); });
}
const untilTeacher = () => screen.findByRole("button", { name: "باني الامتحان" }, LOAD);

describe("H2-0 pin — signing in", () => {
  it("sends the trimmed code with the password as typed and no session header, stores the session, and lands on the welcome page", async () => {
    const api = installApi({ "POST /api/platform-login": () => ok({ role: "teacher", token: TOKEN, displayName: "أ. أحمد" }) });
    render(<App />);
    await signIn("  T-7 ", " p w ");
    await untilTeacher();
    const [login] = api.to("POST /api/platform-login");
    expect(login.body).toEqual({ userCode: "T-7", password: " p w " });
    expect([login.headers.get("Content-Type"), login.headers.get("x-builder-token"), login.headers.get("Authorization")]).toEqual(["application/json", null, null]);
    expect(session()).toEqual([TOKEN, "teacher", "أ. أحمد"]);
    expect(form()).toBeNull();
    expect(document.querySelector(".builder-content")).toBeNull();                        // home, not the builder
    expect(api.to("GET /api/platform-session")).toHaveLength(0);                          // a fresh sign-in needs no probe
    await waitFor(() => expect(api.to("GET /api/project-tracker").length).toBeGreaterThan(0));
    const [teacher] = api.to("GET /api/project-tracker");
    expect([teacher.headers.get("x-builder-token"), teacher.headers.get("Authorization")]).toEqual([TOKEN, "Bearer " + TOKEN]);
  }, 30000);

  it("the form's button is disabled while its request is under way", async () => {
    const api = installApi({ "POST /api/platform-login": () => new Promise<Response>(() => {}) });
    render(<App />);
    await signIn("T-7", "pw");
    expect(button("جارٍ الدخول...").disabled).toBe(true);
    expect(api.to("POST /api/platform-login")).toHaveLength(1);
  }, 30000);

  it("an answer without a role is a teacher's session, without a name an empty one", async () => {
    installApi({ "POST /api/platform-login": () => ok({ token: TOKEN }) });
    render(<App />);
    await signIn("T-7", "pw");
    await untilTeacher();
    expect(session()).toEqual([TOKEN, "teacher", ""]);
  }, 30000);

  it("a refusal shows the server's words; only a server failure adds the tracking code; nothing is stored and the form can be sent again", async () => {
    const answers = [
      json(401, { ok: false, error: "كود المستخدم أو كلمة المرور غير صحيحة." }, { "x-request-id": "req-1" }),
      json(500, { ok: false }, { "x-request-id": "req-2" }),
      json(200, { ok: true })                                                             // a 200 without a token is a refusal too
    ];
    installApi({ "POST /api/platform-login": () => answers.shift() as Response });
    render(<App />);
    await signIn("T-7", "pw");
    await waitFor(() => expect(loginError()).toBe("كود المستخدم أو كلمة المرور غير صحيحة."));
    await signIn("T-7", "pw");
    await waitFor(() => expect(loginError()).toBe("تعذر تسجيل الدخول. (رمز التتبع: req-2)"));
    await signIn("T-7", "pw");
    await waitFor(() => expect(loginError()).toBe("تعذر تسجيل الدخول."));
    expect(session()).toEqual([null, null, null]);
    expect(button("دخول").disabled).toBe(false);
    expect([code().value, pass().value]).toEqual(["T-7", "pw"]);
  }, 30000);
});

describe("H2-0 pin — a sign-in that never got an answer", () => {
  // TODAY the sign-in form does not use the Arabic network message of the teacher's requests: it shows the browser's own words.
  it.each([
    ["a dropped connection", () => Promise.reject(new TypeError("Failed to fetch")), /^Failed to fetch$/],
    ["a gateway's HTML page", () => html(502), /not valid JSON/]
  ] as [string, () => Response | Promise<Response>, RegExp][])("TODAY %s shows the browser's own error", async (_name, answer, words) => {
    installApi({ "POST /api/platform-login": answer });
    render(<App />);
    await signIn("T-7", "pw");
    await waitFor(() => expect(loginError()).toMatch(words));
    expect([session(), button("دخول").disabled]).toEqual([[null, null, null], false]);
  }, 30000);
});

describe("H2-0 pin — ending a session", () => {
  const signedInWithWork = async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1")]), { "POST /api/platform-login": () => ok({ role: "teacher", token: "second-token", displayName: "أ. ليلى" }) });
    await change(document.querySelector(".prompt-card textarea"), "طلب لم يُرسل");
    return api;
  };
  const expectSignedOut = () => {
    expect(form()).toBeTruthy();
    expect([code().value, pass().value]).toEqual(["", ""]);
    expect(session()).toEqual([null, null, null]);
  };

  it("the teacher's own sign-out ends the server session with their token and forgets the open FLAT exam, its plan and the request (what it keeps: App.builderServices.h20)", async () => {
    const api = await signedInWithWork();
    await click(document.querySelector(".app-sidebar-logout"));
    await waitFor(expectSignedOut, LOAD);
    expect(api.to("POST /api/teacher-session/logout").map(s => s.headers.get("x-builder-token"))).toEqual([TOKEN]);
    await signIn("T-8", "pw");
    await click(await untilTeacher());
    await screen.findByRole("button", { name: /الامتحانات المحفوظة/ }, LOAD);
    expect([card("q1"), document.querySelector(".plan-card")]).toEqual([null, null]);
    expect((document.querySelector(".prompt-card textarea") as HTMLTextAreaElement).value).toBe("");
    expect(session()).toEqual(["second-token", "teacher", "أ. ليلى"]);
    await click(document.querySelector(".app-sidebar-logout"));
    await waitFor(expectSignedOut, LOAD);                                                 // what was typed to sign in is not left in the form
  }, 30000);

  it("(sign-out hotfix) unsaved work does not leave its warning behind: the sign-in page is left without a question", async () => {
    await signedInWithWork();
    await change(card("q1").querySelector(".marks-field input"), "3");
    await click(document.querySelector(".app-sidebar-logout"));
    await waitFor(expectSignedOut, LOAD);
    const leave = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(false);
  }, 30000);

  it("a 401 on a teacher's request signs out on this device only: no server sign-out is sent", async () => {
    const api = await signedInWithWork();
    api.routes["GET /api/saved-exams"] = () => json(401, { ok: false, error: "انتهت الجلسة." });
    await click(button(/الامتحانات المحفوظة/));
    await waitFor(expectSignedOut, LOAD);
    expect(api.to("POST /api/teacher-session/logout")).toEqual([]);
  }, 30000);

  it("(sign-out hotfix) the teacher is signed out even when the browser refuses to delete the stored session", async () => {
    installApi();
    storeTeacherSession();
    render(<App />);
    await untilTeacher();
    const stored = sessionStorage;
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => stored.getItem(k), setItem: () => { throw new Error("refused"); }, removeItem: () => { throw new Error("refused"); } });
    await act(async () => { window.dispatchEvent(new Event("eb:teacher-session-expired")); });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    expect(sessionStorage.getItem("examBankBuilderToken")).toBe(TOKEN);
    expect(form()).toBeTruthy();
  }, 30000);

  it("the expired-session event of the other teacher pages signs a teacher out, never a student", async () => {
    installApi();
    storeTeacherSession();
    render(<App />);
    await untilTeacher();
    await act(async () => { window.dispatchEvent(new Event("eb:teacher-session-expired")); });
    expectSignedOut();
    cleanup();

    sessionStorage.setItem("examBankBuilderToken", "student-token");
    installApi({
      "GET /api/platform-session": () => ok({ role: "student", displayName: "سامي" }),
      "GET /api/student-dashboard": () => ok({ student: { userId: "s1", code: "S-1", displayName: "سامي", classId: "c1" }, classroom: { classId: "c1", name: "العاشر", grade: "10", schoolYear: "2026" }, assignments: [], stats: { assigned: 0, completed: 0, average: null } }),
      "GET /api/achievement-feed": () => ok({ posts: [] })
    });
    render(<App />);
    await screen.findByText(/مرحبًا سامي/, {}, LOAD);
    await act(async () => { window.dispatchEvent(new Event("eb:teacher-session-expired")); });
    expect(form()).toBeNull();
    expect(session()).toEqual(["student-token", "student", "سامي"]);
  }, 30000);
});

describe("H2-0 pin — how a teacher's failed request is worded (apiRequest)", () => {
  const CASES: [string, () => Response | Promise<Response>, string][] = [
    ["the server's own message", () => json(400, { ok: false, error: "طلب غير صالح." }), "طلب غير صالح."],
    ["any message of the server, even an English one", () => json(400, { ok: false, error: "Bad request" }), "Bad request"],
    ["a refusal without a message", () => json(404, {}), "حدث خطأ."],
    ["a gateway page on a server failure", () => html(502), "الخادم غير متاح حاليًا. أعد المحاولة بعد قليل."],
    ["a 200 that is not JSON", () => html(200), "استجابة غير متوقعة من الخادم. أعد المحاولة."],
    ["a dropped connection", () => Promise.reject(new TypeError("Failed to fetch")), "تعذر الاتصال بالخادم. تحقق من الاتصال وأعد المحاولة."]
  ];
  it("each failure has its text, the session stays, and the next success clears it", async () => {
    const api = installApi();
    await openBuilder(App);
    await click(button(/الامتحانات المحفوظة/));
    for (const [what, answer, text] of CASES) {
      api.routes["GET /api/saved-exams"] = answer;
      await click(button("↻ تحديث"));
      await untilError(text).catch(e => { throw new Error(what + ": " + String(e)); });
    }
    expect(session()[0]).toBe(TOKEN);
    api.routes["GET /api/saved-exams"] = () => ok({ exams: [] });
    await click(button("↻ تحديث"));
    await waitFor(() => expect(builderError()).toBeNull());
  }, 30000);
});
