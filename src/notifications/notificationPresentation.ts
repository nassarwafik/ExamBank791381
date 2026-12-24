// Phase 6D — how each unified notification reads in the bell panel (Arabic title + one-line preview + icon kind).
// Pure presentation of server data; routing lives in StudentPortal.
import type { NotificationItem, ReactionId } from "./notificationsClient";

export type NotificationIconKind = "message" | "announcement" | "assignment" | "deadline" | "material" | "review" | "recognition";

const REACTION_TEXT: Record<ReactionId, { emoji: string; label: string }> = {
  heart: { emoji: "❤️", label: "أحببته" },
  clap: { emoji: "👏", label: "أحسنت" },
  cheer: { emoji: "🎉", label: "مبروك" },
  fire: { emoji: "🔥", label: "رائع" }
};

/** «حصة واحدة» · «حصتان» · «3 حصص» · «11 حصة» after «و…بعدها». */
function laterLessons(n: number): string {
  if (n === 1) return "حصة واحدة";
  if (n === 2) return "حصتان";
  return n <= 10 ? n + " حصص" : n + " حصة";
}

/** «مرحلة واحدة» · «مرحلتان» · «3 مراحل» · «11 مرحلة». */
function stagesWord(n: number): string {
  if (n === 1) return "مرحلة واحدة";
  if (n === 2) return "مرحلتان";
  return n <= 10 ? n + " مراحل" : n + " مرحلة";
}
/** Phase PN1 — the exam form's line of a project reminder. */
function projectFormText(state: string, answered: number, total: number): string {
  switch (state) {
    case "not_started": return "لم تبدأ الاستمارة بعد";
    case "draft": return "الاستمارة: أجبت عن " + answered + " من " + total;
    case "returned": return "أُعيدت الاستمارة إليك للتعديل";
    case "closed": return "الاستمارة مغلقة";
    default: return "";
  }
}

function formatDue(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try { return d.toLocaleString("ar", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); }
  catch { return d.toISOString().slice(0, 16).replace("T", " "); }
}
const quoted = (title: string) => (title ? "«" + title + "»" : "");
const fmtMark = (n: number) => String(Math.round(n * 100) / 100);

// `grade`: the grade the app composed into `preview` (a reviewed assignment with its score); absent when the preview holds none.
export type NotificationPresentation = { title: string; preview: string; icon: NotificationIconKind; sender?: string; grade?: string };

export function presentNotification(item: NotificationItem): NotificationPresentation {
  switch (item.type) {
    case "direct":
      return { title: item.unread ? "رسالة جديدة من المعلم" : "رسالة من المعلم", preview: item.preview, icon: "message", sender: item.senderDisplayName };
    case "announcement":
      return { title: item.unread ? "إعلان جديد للصف" : "إعلان للصف", preview: item.preview, icon: "announcement", sender: item.senderDisplayName };
    case "assignment_published":
      return { title: "واجب جديد", preview: item.assignmentTitle, icon: "assignment" };
    case "assignment_deadline_extended": {
      const due = formatDue(item.dueAt);
      return { title: "تم تمديد موعد الواجب", preview: quoted(item.assignmentTitle) + (due ? " · حتى " + due : ""), icon: "deadline" };
    }
    case "assignment_reopened":
      return { title: "تمت إعادة فتح الواجب", preview: "أعاد المعلم فتح " + (quoted(item.assignmentTitle) || "الواجب") + " لك", icon: "assignment" };
    case "assignment_returned":   // Tadris+ TU3
      return { title: "مهمة للتعديل", preview: "أعاد المعلم " + (quoted(item.assignmentTitle) || "المهمة") + " لك للتعديل", icon: "assignment" };
    case "assignment_retry_granted":
      return { title: "محاولة إضافية", preview: "منحك المعلم محاولة إضافية في " + (quoted(item.assignmentTitle) || "الواجب"), icon: "assignment" };
    case "assignment_reminder": {
      // Phase 21G.7 — the teacher's reminder to a student who has not submitted yet.
      const due = formatDue(item.dueAt);
      return { title: "تذكير من المعلم", preview: "لم تسلّم " + (quoted(item.assignmentTitle) || "الواجب") + " بعد" + (due ? " · آخر موعد " + due : ""), icon: "deadline" };
    }
    case "attempt_time_extended":
      return { title: "تم تمديد وقت محاولتك", preview: quoted(item.assignmentTitle), icon: "deadline" };
    case "lesson_reminder": {
      // Tadris+ TU7 — about an hour before the lesson; the time is the lesson's current one.
      const at = formatDue(item.scheduledAt);
      return { title: "تذكير بحصة", preview: (quoted(item.lessonTitle) || "حصتك") + " تبدأ قريبًا" + (at ? " · " + at : ""), icon: "deadline" };
    }
    case "lesson_changed": {
      // Tadris+ TU11 — «أُلغيت حصة …» / «تغيّر موعد حصة … إلى …», and for a series «و n حصص بعدها».
      const at = formatDue(item.scheduledAt);
      const lesson = quoted(item.lessonTitle) || "حصتك";
      const more = item.count > 0 ? " و" + laterLessons(item.count) + " بعدها" : "";
      return item.change === "cancelled"
        ? { title: item.count > 0 ? "أُلغيت حصص" : "أُلغيت حصة", preview: lesson + (at ? " · " + at : "") + more, icon: "deadline" }
        : { title: item.count > 0 ? "تغيّر موعد حصص" : "تغيّر موعد حصة", preview: lesson + more + (at ? " · الموعد الجديد " + at : ""), icon: "deadline" };
    }
    // Phase PN1 — the project notices: the reminder says what is left (no mark); the hand-in and the approval carry the student's own marks.
    case "project_reminder": {
      const parts = [quoted(item.projectTitle), "تقدّمك " + item.overallProgress + "%"];
      for (const t of item.tracks) if (t.missing > 0) parts.push(t.title + ": بقيت " + stagesWord(t.missing));
      const form = projectFormText(item.formState, item.answered, item.total);
      if (form) parts.push(form);
      return { title: item.source === "teacher" ? "تذكير من المعلم بمشروعك" : "تذكير بمشروعك", preview: parts.filter(Boolean).join(" · "), icon: "deadline" };
    }
    case "project_form_submitted": {
      const grade = typeof item.grade === "number" ? fmtMark(item.grade) + "/100" : "";
      return { title: "سلّمت استمارة المشروع", preview: [quoted(item.projectTitle), "وصلت استمارتك إلى معلمك", grade ? "علامتك في المشروع " + grade : ""].filter(Boolean).join(" · "), icon: "review", ...(grade ? { grade } : {}) };
    }
    case "project_completed": {
      const form = typeof item.formMark === "number" && typeof item.formOutOf === "number" ? fmtMark(item.formMark) + "/" + fmtMark(item.formOutOf) : "";
      const grade = typeof item.grade === "number" ? fmtMark(item.grade) + "/100" : "";
      const parts = [quoted(item.projectTitle), form ? "علامة الاستمارة " + form : "", grade ? "علامتك النهائية في المشروع " + grade : "", item.remaining > 0 ? "بقيت لك " + stagesWord(item.remaining) : ""];
      return { title: "مبارك! أنهيت مشروعك 🎉", preview: parts.filter(Boolean).join(" · "), icon: "review", ...(grade || form ? { grade: grade || form } : {}) };
    }
    case "learning_module_published":
      return { title: "مادة تعليمية جديدة", preview: item.moduleTitle + (item.courseTitle ? " — " + item.courseTitle : ""), icon: "material" };
    case "bagrut_material":   // BGR58
      return { title: "مادة من معلّمك لامتحان البجروت", preview: (item.courseTitle ? quoted(item.courseTitle) + " · " : "") + "تجدها في «بجروتي+»", icon: "material" };
    case "assignment_reviewed": {
      const graded = item.becameFinal || item.scoreChanged;
      // FEATURE-004 — a grade change with the updated grade on the event reads as the owner's sentence; a still-partial grade says so.
      if (graded && typeof item.score === "number" && typeof item.totalMarks === "number" && item.totalMarks > 0) {
        const grade = fmtMark(item.score) + "/" + fmtMark(item.totalMarks);
        const note = item.feedbackChanged ? " مع ملاحظة جديدة من المعلم." : "";
        // RF1 — a mark that is not final yet is worded exactly as the results page words it: PROVISIONAL («علامة مؤقتة»), never «أصبحت علامتك».
        const preview = item.finalized
          ? "تم تحديث علامتك في امتحان " + quoted(item.assignmentTitle) + "، وأصبحت علامتك " + grade + "." + note
          : "تم تحديث علامتك المؤقتة في امتحان " + quoted(item.assignmentTitle) + "، وهي الآن " + grade + " بانتظار اكتمال التصحيح." + note;
        return { title: item.automatic ? "اكتمل تصحيح امتحانك" : item.finalized ? "تم تحديث علامتك" : "تم تحديث علامتك المؤقتة", preview, icon: "review", grade };
      }
      const title = graded ? (item.automatic ? "اكتمل تصحيح واجبك" : "تم تصحيح واجبك") : "لديك ملاحظة جديدة من المعلم";
      const parts = [quoted(item.assignmentTitle)];
      if (graded && item.finalized && typeof item.percentage === "number") parts.push("النتيجة " + item.percentage + "%");
      if (graded && item.feedbackChanged) parts.push("مع ملاحظة جديدة من المعلم");
      return { title, preview: parts.filter(Boolean).join(" · "), icon: "review" };
    }
    case "teacher_reaction": {
      const r = REACTION_TEXT[item.reaction];
      return { title: "تفاعل المعلم مع إنجازك " + r.emoji, preview: r.label, icon: "recognition" };
    }
    case "teacher_note":
      return { title: "ملاحظة من المعلم", preview: item.notePreview, icon: "recognition" };
  }
}
