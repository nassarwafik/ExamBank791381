const { isSchoolId, readSchool, schoolForTeacher, schoolOfAccount } = require("./schools");

// Tadris+ SK1 — the school key stamped at creation (H8-1, docs/enterprise-school-key-stamp-sk1.md; design
// docs/enterprise-h8-multi-school-architecture.md §6.1; owner decisions 2026-12-22 and 2026-12-24: option «أ», a logical school key,
// observe first, no migration).
//
//   a NEW class   carries `schoolId` = the school of the teacher who OWNS it, read from that teacher's stored account (never from the
//                 request), and only when that school exists in platform/schools/;
//   a NEW student carries `schoolId` = the school stamped on the class it is created in (as it carries that class's `ownerId`), again
//                 only when that school exists.
//
// The stamp is a RECORD, not an authority: in SK1 no access decision, no response to a teacher or a student and no rule of «تطوعي+» or
// «بجروتي+» reads it. It is written once, at creation, and nothing here rewrites it: a teacher who later changes school keeps the
// school on the classes they already have (owner decision H8-ق4: «تبقى للمدرسة»), and a class or student transfer keeps it too.
//
// No school → NO field (absent, never null or ""): a teacher without a school, a shared-password or BUILDER_USERS session, a link to a
// school that does not validate, a class without a stamp. A read that FAILS also gives no field: creation goes on exactly as before
// (the stamp never blocks it), nothing is guessed, and a warning `school.stamp_unavailable` is logged. An unstamped new class is the
// same «بلا مدرسة» state as every class created before SK1: the H8-2 inventory finds it, and only the owner's ledgered decision ever
// assigns it (AGENTS.md §10: «legacy data is never assigned arbitrarily»).

const NONE = Object.freeze({});

async function stampOf(load, where, obs) {
  try {
    const school = await load();
    return school && isSchoolId(school.schoolId) ? { schoolId: school.schoolId } : NONE;
  } catch (e) {
    obs?.logWarn?.("school.stamp_unavailable", { where, reason: String((e && e.code) || "error") });
    return NONE;
  }
}

/** The stamp for a class created by the verified teacher session `user` (requireTeacherSession's user): `{ schoolId }` or `{}`. */
function schoolStampForTeacher(container, user, deps = {}, obs = null) {
  return stampOf(() => schoolForTeacher(container, user, deps), "teacher", obs);
}

/** The stamp for a class created FOR the stored teacher account `account` (owner console, «بجروتي+» layer build). */
function schoolStampForAccount(container, account, deps = {}, obs = null) {
  return stampOf(() => schoolOfAccount(container, account, deps), "account", obs);
}

/** The stamp for a student created in `classroom`: the class's own stamp, when that school exists. */
function schoolStampOfClass(container, classroom, deps = {}, obs = null) {
  if (!classroom || !isSchoolId(classroom.schoolId)) return Promise.resolve(NONE);
  return stampOf(() => readSchool(container, classroom.schoolId, deps), "class", obs);
}

module.exports = { schoolStampForTeacher, schoolStampForAccount, schoolStampOfClass };
