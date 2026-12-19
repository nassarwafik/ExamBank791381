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
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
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

  function server(archived = false) {
    const ctx = createMemoryContainer({ "platform/classes/c1.json": room(archived ? { status: "archived", active: false } : {}), "platform/users/s1.json": user("s1"), "platform/users/s2.json": user("s2") });
    const deps = { requireBuilderAuth: () => ({ ok: true, user: { sub: "teacher-1" } }), container: ctx.container, getContainer: () => ctx.container, recordAuditEvent: async () => {}, recordProjectMilestones: async () => {} };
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

  it("an archived (read-only) class offers no «ذكّر بالمشروع»", async () => {
    server(true);
    await mountDetail();
    expect(screen.queryByRole("button", { name: "ذكّر بالمشروع" })).toBeNull();
  });
});
