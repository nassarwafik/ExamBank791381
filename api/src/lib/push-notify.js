// Phase 6B — send a Web Push notification to a STUDENT when a teacher's direct message has been SAVED.
//
// Rules:
//  - The message is the source of truth; this is a best-effort side effect. Nothing here throws to the caller:
//    missing/invalid VAPID configuration, a push service outage, timeouts or expired subscriptions only produce a
//    result summary (and a redacted log line). Callers await it with a time bound (see notifyWithTimeout).
//  - The notification carries NO message content (lock screens are shared/visible): a fixed Arabic title/body.
//  - Every stored subscription of the student is tried independently (Promise.allSettled). 404/410 from the push
//    service = the browser unsubscribed → the subscription is removed. Any other failure is kept (may be transient).
//    401/403 are deliberately KEPT too: besides a subscription made with an old VAPID key (rotation), they are also what
//    every device returns when the SERVER's own VAPID configuration is wrong (bad/expired JWT, wrong subject, clock
//    skew) — deleting on them would wipe all students' devices on a server misconfiguration. Rotation is repaired on
//    the device instead: the page detects a subscription made with another key and offers «إعادة تفعيل الإشعارات».
//  - FAIL-CLOSED ownership: a device is used only when its owner record explicitly names this student. A missing,
//    released or foreign owner record means no send (the stale list entry is cleaned up by claim, never blindly).
//  - Only the canonical endpoint (push-subscriptions.canonicalEndpoint, the value validated at subscribe time) is ever
//    handed to the sender; an entry that is not canonical is never sent to.
//  - Configuration comes only from environment variables; the private key is never logged or sent to clients.

// web-push 4 is an ES module. It is loaded with import() the first time a notification is really sent: that works from this
// CommonJS module on every Node version the Functions runtime may run (require() of an ES module needs Node 22.12+), and a request
// that never sends (no configuration, no subscription, a test with its own sender) never loads it. `defaultSender` is the one
// object the real send goes through, so a test can watch it (an ES module's own exports cannot be spied on).
let webPushModule = null;
const loadWebPush = () => (webPushModule ||= import("web-push"));
const defaultSender = {
  async sendNotification(subscription, payload, options) {
    const webpush = await loadWebPush();
    return webpush.sendNotification(subscription, payload, options);
  }
};
const { pseudonym } = require("./observability");
const { listStudentSubscriptions, ownerRecord, removeExpiredSubscriptions, canonicalEndpoint } = require("./push-subscriptions");

const ENV_PUBLIC = "WEB_PUSH_VAPID_PUBLIC_KEY";
const ENV_PRIVATE = "WEB_PUSH_VAPID_PRIVATE_KEY";
const ENV_SUBJECT = "WEB_PUSH_VAPID_SUBJECT";
const PUSH_TTL_SECONDS = 24 * 60 * 60;
const PUSH_REQUEST_TIMEOUT_MS = 5000;
const NOTIFY_TIME_BUDGET_MS = 8000;

const MESSAGE_NOTIFICATION = Object.freeze({ type: "message", title: "رسالة جديدة", body: "لديك رسالة جديدة من المعلم.", url: "./", tag: "eb-message" });
// D4 (item 8) — assignment notifications. Same rule as messages: FIXED, generic Arabic text (a lock screen is shared/visible), never
// an assignment title, a mark, a teacher note or a name. The student opens the app to see which assignment (the bell has it).
const ASSIGNMENT_NOTIFICATIONS = Object.freeze({
  assignment_published: Object.freeze({ type: "assignment_published", title: "واجب جديد", body: "نشر معلمك واجبًا جديدًا لصفّك.", url: "./", tag: "eb-assignment" }),
  assignment_deadline_extended: Object.freeze({ type: "assignment_deadline_extended", title: "تمديد موعد واجب", body: "مدّد معلمك موعد تسليم أحد الواجبات.", url: "./", tag: "eb-assignment" }),
  assignment_reopened: Object.freeze({ type: "assignment_reopened", title: "إعادة فتح واجب", body: "أعاد معلمك فتح أحد الواجبات.", url: "./", tag: "eb-assignment" }),
  assignment_retry_granted: Object.freeze({ type: "assignment_retry_granted", title: "محاولة إضافية", body: "منحك معلمك محاولة إضافية في أحد الواجبات.", url: "./", tag: "eb-assignment" }),
  assignment_reminder: Object.freeze({ type: "assignment_reminder", title: "تذكير بواجب", body: "لديك واجب لم تسلّمه بعد. افتح المنصة لمعرفة الموعد.", url: "./", tag: "eb-reminder" }),
  assignment_reviewed: Object.freeze({ type: "assignment_reviewed", title: "نتيجة جديدة", body: "صدرت نتيجة أحد واجباتك.", url: "./", tag: "eb-result" }),
  // Tadris+ TU3 — the same generic rule: no title, no question, no comment on a lock screen
  assignment_returned: Object.freeze({ type: "assignment_returned", title: "مهمة للتعديل", body: "أعاد معلمك إحدى مهامك للتعديل.", url: "./", tag: "eb-assignment" }),
  // Tadris+ TU7 — about an hour before a planned lesson; the same rule: no lesson title, no time, no name on a lock screen
  lesson_reminder: Object.freeze({ type: "lesson_reminder", title: "تذكير بحصة", body: "لديك حصة بعد قليل. افتح المنصة لمعرفة موعدها.", url: "./", tag: "eb-lesson" }),
  // Tadris+ TU11 — a lesson cancelled or moved; the same rule: which lesson and its new time are in the bell, never on a lock screen
  lesson_changed: Object.freeze({ type: "lesson_changed", title: "تغيير في حصة", body: "أُلغيت إحدى حصصك أو تغيّر موعدها. افتح المنصة لمعرفة التفاصيل.", url: "./", tag: "eb-lesson" }),
  // Phase PN1 — the project notices; the same rule: no project's numbers, no stage and no mark on a lock screen
  project_reminder: Object.freeze({ type: "project_reminder", title: "تذكير بمشروعك", body: "بقي لك عمل في مشروعك. افتح المنصة لترى ما ينقصك.", url: "./", tag: "eb-project" }),
  project_form_submitted: Object.freeze({ type: "project_form_submitted", title: "سلّمت استمارة المشروع", body: "وصلت استمارتك إلى معلمك. افتح المنصة لترى علامتك.", url: "./", tag: "eb-project" }),
  project_completed: Object.freeze({ type: "project_completed", title: "مبارك! أنهيت مشروعك", body: "اعتمد معلمك استمارة مشروعك. افتح المنصة لترى علامتك النهائية.", url: "./", tag: "eb-project" })
});

function b64urlBytes(value) {
  try { return Buffer.from(String(value).replace(/-/g, "+").replace(/_/g, "/"), "base64").length; } catch { return 0; }
}

/** Server-side Web Push configuration. `available:false` (with a reason) whenever anything is missing or malformed. */
function pushConfig(env = process.env) {
  const publicKey = String(env[ENV_PUBLIC] || "").trim();
  const privateKey = String(env[ENV_PRIVATE] || "").trim();
  const subject = String(env[ENV_SUBJECT] || "").trim();
  if (!publicKey || !privateKey || !subject) return { available: false, reason: "unconfigured" };
  if (!/^(mailto:\S+@\S+|https:\/\/\S+)$/.test(subject)) return { available: false, reason: "invalidSubject" };
  if (!/^[A-Za-z0-9_-]+$/.test(publicKey) || b64urlBytes(publicKey) !== 65) return { available: false, reason: "invalidPublicKey" };
  if (!/^[A-Za-z0-9_-]+$/.test(privateKey) || b64urlBytes(privateKey) !== 32) return { available: false, reason: "invalidPrivateKey" };
  return { available: true, publicKey, privateKey, subject };
}

function endpointHost(endpoint) {
  try { return new URL(endpoint).hostname; } catch { return ""; }
}

/**
 * Send one fixed notification to every eligible device of `studentId`. Never throws. Returns a summary:
 * { status: "unconfigured" | "no-subscriptions" | "sent", attempted, delivered, expired, failed }.
 */
async function notifyStudent(container, studentId, notification, deps = {}, log = null) {
  const summary = { status: "sent", attempted: 0, delivered: 0, expired: 0, failed: 0 };
  const warn = (event, fields) => { try { if (log && log.logWarn) log.logWarn(event, { student: pseudonym(studentId), ...fields }); } catch { /* logging is best-effort */ } };
  try {
    const config = (deps.pushConfig || pushConfig)();
    if (!config.available) return { ...summary, status: "unconfigured" };
    const subs = await listStudentSubscriptions(container, studentId, deps);
    if (!subs.length) return { ...summary, status: "no-subscriptions" };
    // undefined = the owner record could not be read (skip this time, no cleanup); null = no owner record at all.
    const owners = await Promise.all(subs.map(s => ownerRecord(container, s.id, deps).catch(() => undefined)));
    const eligible = (s, i) => !!owners[i] && owners[i].studentId === studentId && canonicalEndpoint(s.endpoint) === s.endpoint;
    const deliver = subs.filter(eligible);
    const stale = subs.filter((s, i) => owners[i] !== undefined && !eligible(s, i)).map(s => ({ id: s.id, claim: s.claim || "" }));
    if (!deliver.length && !stale.length) return { ...summary, status: "no-subscriptions" };

    const send = deps.sendNotification || ((sub, payload, options) => defaultSender.sendNotification(sub, payload, options));
    const payload = JSON.stringify(notification);
    const options = {
      vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey },
      TTL: PUSH_TTL_SECONDS, urgency: "normal", timeout: PUSH_REQUEST_TIMEOUT_MS, topic: notification.tag
    };
    summary.attempted = deliver.length;
    // `s.endpoint` is the canonical endpoint (checked in `eligible`): exactly the URL that was validated.
    const results = await Promise.allSettled(deliver.map(s => send({ endpoint: s.endpoint, keys: s.keys }, payload, options)));
    const cleanup = [...stale];
    results.forEach((r, i) => {
      if (r.status === "fulfilled") { summary.delivered += 1; return; }
      const statusCode = Number(r.reason && r.reason.statusCode) || 0;
      if (statusCode === 404 || statusCode === 410) { summary.expired += 1; cleanup.push({ id: deliver[i].id, claim: deliver[i].claim || "" }); return; }
      summary.failed += 1;
      warn("push.send.failed", { host: endpointHost(deliver[i].endpoint), statusCode });   // never the endpoint/keys
    });
    if (cleanup.length) {
      try { await (deps.removeExpiredSubscriptions || removeExpiredSubscriptions)(container, studentId, cleanup, deps); }
      catch (e) { warn("push.cleanup.failed", { count: cleanup.length, statusCode: Number(e && e.statusCode) || 0 }); }
    }
    return summary;
  } catch (e) {
    warn("push.notify.failed", { statusCode: Number(e && e.statusCode) || 0 });
    return { ...summary, status: "error" };
  }
}

/** Notify `studentId` that a new teacher message is waiting (Phase 6B). */
function notifyStudentOfNewMessage(container, studentId, deps = {}, log = null) {
  return notifyStudent(container, studentId, MESSAGE_NOTIFICATION, deps, log);
}

/** D4 — notify `studentId` of an assignment event of `type` (a key of ASSIGNMENT_NOTIFICATIONS); an unknown type sends nothing. */
async function notifyStudentOfAssignmentEvent(container, studentId, type, deps = {}, log = null) {
  const notification = Object.prototype.hasOwnProperty.call(ASSIGNMENT_NOTIFICATIONS, type) ? ASSIGNMENT_NOTIFICATIONS[type] : null;
  if (!notification) return { status: "unsupported", attempted: 0, delivered: 0, expired: 0, failed: 0 };
  return notifyStudent(container, studentId, notification, deps, log);
}

/** Await the notification with a hard time budget, so a slow push service can never hold up the send response. */
async function notifyWithTimeout(promise, ms = NOTIFY_TIME_BUDGET_MS) {
  let timer;
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve({ status: "timeout" }), ms); });
  try { return await Promise.race([Promise.resolve(promise).catch(() => ({ status: "error" })), timeout]); }
  finally { clearTimeout(timer); }
}

module.exports = {
  ENV_PUBLIC, ENV_PRIVATE, ENV_SUBJECT, MESSAGE_NOTIFICATION, ASSIGNMENT_NOTIFICATIONS, NOTIFY_TIME_BUDGET_MS, PUSH_REQUEST_TIMEOUT_MS,
  pushConfig, notifyStudentOfNewMessage, notifyStudentOfAssignmentEvent, notifyWithTimeout, defaultSender
};
