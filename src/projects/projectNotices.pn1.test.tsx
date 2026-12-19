// @vitest-environment happy-dom
// Phase PN1 — the student's project notices on the client (docs/enterprise-project-notices-pn1.md):
//   - the bell reads the three notices (a reminder with no mark; the hand-in and the congratulation with the student's own marks),
//     drops a malformed one, and leads to the project's form while it still needs work, else to the project;
//   - an automatic message shows «رسالة تلقائية» and the button to its project (only where the page offers the link);
//   - the teacher's «ذكّر الطلاب» on the student cards (the students shown, after a confirmation) and «ذكّر بالمشروع» in one
//     student's profile (that student only, through the REAL project-tracker handler), each with a line that says what was sent.
/// <reference types="node" />
import { createRequire } from "node:module";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import { notificationItemOf, projectNoticeTarget, isProjectNotification, type ProjectNotification } from "../notifications/notificationsClient";
import { presentNotification } from "../notifications/notificationPresentation";
import { MessageThread } from "../messages/MessageParts";
import type { MessageView } from "../messages/messagesClient";
import ProjectStudentCards from "./ProjectStudentCards";
import ProjectStudentDetail from "./ProjectStudentDetail";
import { remindSummary } from "./studentCardsView";
import type { StudentCard, TrackMeta } from "./types";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const REMINDER = {
  id: "s-1", type: "project_reminder", createdAt: "2026-12-20T14:30:00.000Z", unread: true, projectCode: "794589", projectTitle: "مشروع 794589", source: "teacher",
  overallProgress: 40, formState: "draft", answered: 12, total: 30,
  tracks: [{ trackId: "book", title: "الكتاب", progress: 50, missing: 3, titles: ["أ", "ب", "ج"] }, { trackId: "packetTracer", title: "Packet Tracer", progress: 100, missing: 0, titles: [] }]
};

describe("PN1 the bell", () => {
  it("parses the three notices and drops a malformed one", () => {
    const r = notificationItemOf(REMINDER) as ProjectNotification;
    expect(r).toMatchObject({ type: "project_reminder", projectCode: "794589", formState: "draft", answered: 12, total: 30, source: "teacher" });
    expect(isProjectNotification(r)).toBe(true);
    expect(notificationItemOf({ ...REMINDER, projectCode: "../x" })).toBeNull();
    expect(notificationItemOf({ ...REMINDER, formState: "weird" })).toMatchObject({ formState: "none" });
    expect(notificationItemOf({ id: "s-2", type: "project_completed", projectCode: "794589", projectTitle: "م", formMark: 88, formOutOf: 100, grade: "x", remaining: 0 })).toMatchObject({ formMark: 88, formOutOf: 100, grade: null });
  });

  it("the wording: a reminder says what is left and carries no mark; the hand-in and the approval carry the student's marks", () => {
    const r = presentNotification(notificationItemOf(REMINDER)!);
    expect(r.title).toBe("تذكير من المعلم بمشروعك");
    expect(r.preview).toBe("«مشروع 794589» · تقدّمك 40% · الكتاب: بقيت 3 مراحل · الاستمارة: أجبت عن 12 من 30");
    expect(r.grade).toBeUndefined();
    expect(presentNotification(notificationItemOf({ ...REMINDER, source: "weekly", formState: "not_started" })!)).toMatchObject({ title: "تذكير بمشروعك" });
    const sub = presentNotification(notificationItemOf({ id: "s-3", type: "project_form_submitted", projectCode: "794589", projectTitle: "مشروع 794589", grade: 72, remaining: 1 })!);
    expect(sub).toMatchObject({ title: "سلّمت استمارة المشروع", grade: "72/100" });
    const done = presentNotification(notificationItemOf({ id: "s-4", type: "project_completed", projectCode: "794589", projectTitle: "مشروع 794589", formMark: 88, formOutOf: 100, grade: 95, remaining: 0 })!);
    expect(done.title).toBe("مبارك! أنهيت مشروعك 🎉");
    expect(done.preview).toBe("«مشروع 794589» · علامة الاستمارة 88/100 · علامتك النهائية في المشروع 95/100");
  });

  it("where a notice leads: the form while it needs work, else the project", () => {
    expect(projectNoticeTarget(notificationItemOf(REMINDER) as ProjectNotification)).toBe("form");
    expect(projectNoticeTarget(notificationItemOf({ ...REMINDER, formState: "handed_in" }) as ProjectNotification)).toBe("project");
    expect(projectNoticeTarget(notificationItemOf({ id: "s-4", type: "project_completed", projectCode: "794589", projectTitle: "م" }) as ProjectNotification)).toBe("project");
  });
});

describe("PN1 the automatic message", () => {
  const msg = (over: Partial<MessageView>): MessageView => ({ messageId: "1", kind: "direct", senderRole: "teacher", senderDisplayName: "أ. سمر", body: "تذكير", createdAt: "2026-12-20T14:30:00.000Z", ...over });
  it("is marked «رسالة تلقائية» and offers its project's button where the page gives the link", () => {
    const open = vi.fn();
    render(<MessageThread messages={[msg({ automated: true, projectLink: { projectCode: "794589", target: "form" } })]} ariaLabel="المحادثة" emptyText="" isMine={() => false} labelFor={() => "المعلم"} onProjectLink={open} />);
    expect(screen.getByText("رسالة تلقائية")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "افتح الاستمارة" }));
    expect(open).toHaveBeenCalledWith({ projectCode: "794589", target: "form" });
  });
  it("no button without the page's link handler (the teacher's view), and none for a malformed link", () => {
    render(<MessageThread messages={[msg({ automated: true, projectLink: { projectCode: "794589", target: "project" } })]} ariaLabel="أ" emptyText="" isMine={() => true} labelFor={() => "أنت"} />);
    expect(screen.queryByRole("button", { name: "افتح المشروع" })).toBeNull();
    cleanup();
    render(<MessageThread messages={[msg({ automated: true, projectLink: { projectCode: "a/b", target: "form" } as never })]} ariaLabel="ب" emptyText="" isMine={() => false} labelFor={() => "المعلم"} onProjectLink={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "افتح الاستمارة" })).toBeNull();
  });
});

describe("PN1 the teacher's «ذكّر»", () => {
  const TRACKS: TrackMeta[] = [{ trackId: "book", title: "الكتاب" }] as TrackMeta[];
  const card = (studentId: string, displayName: string): StudentCard => ({
    studentId, displayName, code: "C" + studentId, overallProgress: 10, trackProgress: { book: 10 },
    counts: { not_started: 9, in_progress: 1, ready_for_review: 0, approved: 0 }, readyForReviewCount: 0, complete: false, updatedAt: "", stale: false
  });
  function route(readOnly = false) {
    const posts: Record<string, unknown>[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init && init.method === "POST") {
        const body = JSON.parse(String(init.body));
        posts.push(body);
        return { ok: true, status: 200, json: async () => ({ ok: true, sent: body.studentIds ? 1 : 1, nothing: body.studentIds ? 0 : 1, alreadySent: 0, failed: 0 }) } as Response;
      }
      if (url.includes("resource=students")) return { ok: true, status: 200, json: async () => ({ ok: true, students: [card("a", "سيرين"), card("b", "طارق")], config: { lateThreshold: 40 }, readOnly }) } as Response;
      return { ok: false, status: 404, json: async () => ({ ok: false }) } as Response;
    }) as unknown as typeof fetch;
    return posts;
  }
  const mount = () => render(<ProjectStudentCards token="t" projectCode="794589" classId="c1" tracks={TRACKS} onOpenStudent={vi.fn()} />);

  it("the whole class after a confirmation (no list sent); a read-only class offers no «ذكّر»", async () => {
    const posts = route();
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "ذكّر الطلاب" }));
    fireEvent.click(await screen.findByRole("button", { name: "أرسل التذكير" }));
    expect(await screen.findByText("أُرسل التذكير إلى طالب واحد. طالب واحد لا ينقصه شيء.")).toBeTruthy();
    expect(posts).toEqual([{ projectCode: "794589", action: "students.remind", classId: "c1" }]);
    cleanup();
    route(true);
    mount();
    await screen.findByText("سيرين", { selector: ".eb-student-card-name strong" });
    expect(screen.queryByRole("button", { name: "ذكّر الطلاب" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^ذكّر / })).toBeNull();
  });

  it("the cards keep their one action: no «ذكّر» on a card", async () => {
    route();
    mount();
    const cardEl = (await screen.findByText("سيرين", { selector: ".eb-student-card-name strong" })).closest(".eb-student-card") as HTMLElement;
    expect(within(cardEl).queryByRole("button", { name: /ذكّر/ })).toBeNull();
  });

  it("the summary line", () => {
    expect(remindSummary({ sent: 3, nothing: 2, alreadySent: 1, failed: 0 })).toBe("أُرسل التذكير إلى 3 طلاب. طالبان لا ينقصهم شيء. طالب واحد ذُكّر خلال الساعة الأخيرة.");
    expect(remindSummary({ sent: 0, nothing: 0, alreadySent: 0, failed: 0 })).toBe("لم يُرسل أي تذكير.");
  });
});

describe("PN1 «ذكّر بالمشروع» in the student's profile (the real handler)", () => {
  const nodeRequire = createRequire(import.meta.url);
  const { handler: tracker } = nodeRequire("../../api/src/functions/project-tracker.js");
  const { getProjectDefinition } = nodeRequire("../../api/src/lib/project-tracker/registry.js");
  const { createMemoryContainer } = nodeRequire("../../api/tests/fixtures/memory-container.js");
  const NOW = "2026-03-01T00:00:00.000Z";
  const user = (id: string) => ({ userId: id, role: "student", active: true, archived: false, authVersion: 1, classId: "c1", displayName: "طالب " + id, code: "C" + id });
  const room = (over: Record<string, unknown> = {}) => ({ classId: "c1", name: "صف c1", ownerId: "teacher-1", active: true, status: "active", studentIds: [], programCodes: ["794589"], schoolYear: "2026", updatedAt: NOW, createdAt: NOW, ...over });

  function server(archived = false, over: Record<string, unknown> = {}) {
    const ctx = createMemoryContainer({ "platform/classes/c1.json": room(archived ? { status: "archived", active: false } : {}), "platform/users/s1.json": user("s1"), "platform/users/s2.json": user("s2") });
    const deps = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {}, ...over };
    const posts: Record<string, unknown>[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method || "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      if (method === "POST") posts.push(body);
      const r = await tracker({ method, url: "https://x" + String(input), json: async () => body ?? {} }, deps);
      return { ok: r.status < 400, status: r.status, json: async () => r.jsonBody } as Response;
    }) as unknown as typeof fetch;
    return { posts, ctx };
  }
  const mountDetail = async () => {
    render(<ProjectStudentDetail token="t" projectCode="794589" classId="c1" studentId="s1" tracks={getProjectDefinition("794589").tracks} onBack={() => {}} onChanged={vi.fn()} onReadyChanged={vi.fn()} />);
    await screen.findByRole("heading", { level: 2, name: "ملف المشروع: طالب s1" });
    await screen.findByRole("table");
  };

  it("sends this student's reminder only, says so, and a second press within the hour sends nothing", async () => {
    const { posts } = server();
    await mountDetail();
    fireEvent.click(screen.getByRole("button", { name: "ذكّر بالمشروع" }));
    expect(await screen.findByText("أُرسل التذكير إلى الطالب: إشعار ورسالة تلقائية فيها تقدّمه وما بقي له ورابط الاستمارة.")).toBeTruthy();
    expect(posts).toEqual([{ projectCode: "794589", action: "students.remind", classId: "c1", studentIds: ["s1"] }]);
    fireEvent.click(await screen.findByRole("button", { name: "ذكّر بالمشروع" }));
    expect(await screen.findByText("ذُكّر هذا الطالب خلال الساعة الأخيرة.")).toBeTruthy();
  });

  it("T12 — a send that failed says so (never «nothing left»)", async () => {
    server(false, { remindClassStudents: async () => ({ sent: 0, nothing: 0, alreadySent: 0, notMember: 0, failed: 1, messages: 0 }) });
    await mountDetail();
    fireEvent.click(screen.getByRole("button", { name: "ذكّر بالمشروع" }));
    expect(await screen.findByText("تعذر إرسال التذكير.")).toBeTruthy();
    expect(screen.queryByText(/لا ينقص هذا الطالب شيء/)).toBeNull();
  });

  it("an archived (read-only) class offers no «ذكّر بالمشروع»", async () => {
    server(true);
    await mountDetail();
    expect(screen.queryByRole("button", { name: "ذكّر بالمشروع" })).toBeNull();
  });
});

// Phase PN1 — mutation follow-up for the interface (docs/enterprise-project-notices-pn1.md, "Mutation proof — the interface"): each
// test kills a planted defect the first interface campaign let survive (the mutant id is in the test's name).
describe("PN1 interface rules proven by mutation", () => {
  const base = { id: "s-9", createdAt: "2026-12-20T14:30:00.000Z", unread: false, projectCode: "794589", projectTitle: "مشروع 794589" };

  it("B3 / B7 / B8 — the bell reads an unknown source as weekly, keeps only text titles and drops a track without an id", () => {
    const r = notificationItemOf({ ...REMINDER, source: "x", tracks: [{ trackId: "book", title: "الكتاب", progress: 50, missing: 2, titles: ["أ", 7, null, "ب"] }, { title: "بلا معرّف", missing: 1 }] }) as ProjectNotification & { tracks: { titles: string[] }[] };
    expect(r).toMatchObject({ source: "weekly" });
    expect(r.tracks).toHaveLength(1);
    expect(r.tracks[0].titles).toEqual(["أ", "ب"]);
  });

  it("B4 / B5 / B6 — a mark that is not a non-negative number is no mark", () => {
    expect(notificationItemOf({ ...base, type: "project_form_submitted", grade: "90", remaining: 0 })).toMatchObject({ grade: null });
    expect(notificationItemOf({ ...base, type: "project_form_submitted", grade: -5, remaining: 0 })).toMatchObject({ grade: null });
    expect(notificationItemOf({ ...base, type: "project_completed", formMark: "88", formOutOf: 100, grade: 95, remaining: 0 })).toMatchObject({ formMark: null, formOutOf: 100, grade: 95 });
  });

  it("B9 / B11 — a returned form leads to the form; all three notices are project notices", () => {
    expect(projectNoticeTarget(notificationItemOf({ ...REMINDER, formState: "returned" }) as ProjectNotification)).toBe("form");
    expect(projectNoticeTarget(notificationItemOf({ ...REMINDER, formState: "not_started" }) as ProjectNotification)).toBe("form");
    for (const type of ["project_reminder", "project_form_submitted", "project_completed"]) expect(isProjectNotification(notificationItemOf({ ...REMINDER, type })!), type).toBe(true);
  });

  it("W4 / W5 / W6 — the reminder names a returned or unstarted form, and two stages as «مرحلتان»", () => {
    const p = (over: Record<string, unknown>) => presentNotification(notificationItemOf({ ...REMINDER, ...over })!).preview;
    expect(p({ formState: "returned" })).toContain("أُعيدت الاستمارة إليك للتعديل");
    expect(p({ formState: "not_started" })).toContain("لم تبدأ الاستمارة بعد");
    expect(p({ tracks: [{ trackId: "book", title: "الكتاب", progress: 50, missing: 2, titles: [] }] })).toContain("الكتاب: بقيت مرحلتان");
  });

  it("W7 / W9 / W10 — no mark is shown that the student does not have; the congratulation says what is left and badges the mark", () => {
    const sub = presentNotification(notificationItemOf({ ...base, type: "project_form_submitted", grade: null, remaining: 1 })!);
    expect(sub.grade).toBeUndefined();
    expect(sub.preview).not.toContain("علامتك");
    const done = presentNotification(notificationItemOf({ ...base, type: "project_completed", formMark: 88, formOutOf: 100, grade: 95, remaining: 3 })!);
    expect(done.preview).toContain("بقيت لك 3 مراحل");
    expect(done.grade).toBe("95/100");
    expect(presentNotification(notificationItemOf({ ...base, type: "project_completed", formMark: 88, formOutOf: 100, grade: null, remaining: 0 })!).grade).toBe("88/100");
  });

  it("M3 / M5 / M7 — no button for an unknown target; a deleted message keeps neither its button nor its tag", () => {
    const m = (over: Partial<MessageView>): MessageView => ({ messageId: "1", kind: "direct", senderRole: "teacher", senderDisplayName: "أ. سمر", body: "تذكير", createdAt: "2026-12-20T14:30:00.000Z", automated: true, ...over });
    render(<MessageThread messages={[m({ projectLink: { projectCode: "794589", target: "elsewhere" } as never })]} ariaLabel="أ" emptyText="" isMine={() => false} labelFor={() => "المعلم"} onProjectLink={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /افتح/ })).toBeNull();
    cleanup();
    render(<MessageThread messages={[m({ deleted: true, projectLink: { projectCode: "794589", target: "form" } })]} ariaLabel="ب" emptyText="" isMine={() => false} labelFor={() => "المعلم"} onProjectLink={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "افتح الاستمارة" })).toBeNull();
    expect(screen.queryByText("رسالة تلقائية")).toBeNull();
  });
});

describe("PN1 interface — the teacher's «ذكّر الطلاب» proven by mutation", () => {
  const TRACKS: TrackMeta[] = [{ trackId: "book", title: "الكتاب" }] as TrackMeta[];
  const card = (studentId: string, displayName: string): StudentCard => ({
    studentId, displayName, code: "C" + studentId, overallProgress: 10, trackProgress: { book: 10 },
    counts: { not_started: 9, in_progress: 1, ready_for_review: 0, approved: 0 }, readyForReviewCount: 0, complete: false, updatedAt: "", stale: false
  });
  function route(students: StudentCard[], reply: (body: Record<string, unknown>) => Record<string, unknown> = b => ({ ok: true, sent: Array.isArray(b.studentIds) ? (b.studentIds as string[]).length : 1, nothing: 0, alreadySent: 0, failed: 0 })) {
    const posts: Record<string, unknown>[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init && init.method === "POST") { const body = JSON.parse(String(init.body)); posts.push(body); return { ok: true, status: 200, json: async () => reply(body) } as Response; }
      if (url.includes("resource=students")) return { ok: true, status: 200, json: async () => ({ ok: true, students, config: { lateThreshold: 40 }, readOnly: false }) } as Response;
      return { ok: false, status: 404, json: async () => ({ ok: false }) } as Response;
    }) as unknown as typeof fetch;
    return posts;
  }
  const mount = async () => { render(<ProjectStudentCards token="t" projectCode="794589" classId="c1" tracks={TRACKS} onOpenStudent={vi.fn()} />); await screen.findByRole("button", { name: "ذكّر الطلاب" }); };

  it("T2 — the students a search shows, not the whole class", async () => {
    const posts = route([card("a", "سيرين"), card("b", "طارق")]);
    await mount();
    fireEvent.change(screen.getByPlaceholderText("ابحث باسم الطالب أو الكود"), { target: { value: "طارق" } });
    fireEvent.click(screen.getByRole("button", { name: "ذكّر الطلاب" }));
    fireEvent.click(await screen.findByRole("button", { name: "أرسل التذكير" }));
    await screen.findByText("أُرسل التذكير إلى طالب واحد.");
    expect(posts).toEqual([{ projectCode: "794589", action: "students.remind", classId: "c1", studentIds: ["b"] }]);
  });

  it("T3 — a cancelled confirmation sends nothing", async () => {
    const posts = route([card("a", "سيرين")]);
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "ذكّر الطلاب" }));
    fireEvent.click(await screen.findByRole("button", { name: "إلغاء" }));
    await act(async () => { await Promise.resolve(); });
    expect(posts).toEqual([]);
  });

  it("T4 — more than 200 shown students go in batches of at most 200", async () => {
    const many = Array.from({ length: 201 }, (_, i) => card("s" + i, "طالب " + i));
    const posts = route(many);
    await mount();
    fireEvent.change(screen.getByPlaceholderText("ابحث باسم الطالب أو الكود"), { target: { value: "طالب" } });
    fireEvent.click(screen.getByRole("button", { name: "ذكّر الطلاب" }));
    fireEvent.click(await screen.findByRole("button", { name: "أرسل التذكير" }));
    await screen.findByText("أُرسل التذكير إلى 201 طالبًا.");
    expect(posts.map(p => (p.studentIds as string[]).length)).toEqual([200, 1]);
  });

  it("T6 / T8 — a send that failed for everyone is an alert that says so", async () => {
    route([card("a", "سيرين")], () => ({ ok: true, sent: 0, nothing: 0, alreadySent: 0, failed: 1 }));
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "ذكّر الطلاب" }));
    fireEvent.click(await screen.findByRole("button", { name: "أرسل التذكير" }));
    expect((await screen.findByRole("alert")).textContent).toBe("تعذر الإرسال إلى طالب واحد.");
  });
});
