// BGR23 — «بجروتي+»: the school's calendar day. An exam «still ahead» is one dated today or later, and «today» is the day at the school
// (Asia/Jerusalem — the same clock as «تطوعي+», lib/volunteer/time.js), never the UTC day: between midnight and 02:00 (03:00 in summer)
// the UTC date is still yesterday's, and an exam of yesterday would be shown to the student and the staff as still ahead.
const { ZONE, todayLocal } = require("../volunteer/time");

/** The school's calendar day of an instant: "YYYY-MM-DD". */
const schoolToday = nowMs => todayLocal(nowMs);

module.exports = { SCHOOL_ZONE: ZONE, schoolToday };
