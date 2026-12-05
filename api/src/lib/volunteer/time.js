// TV5 — «تطوعي+»: the school's clock. Dates and times of a session are the school's local ones (Asia/Jerusalem, as in the standalone
// app): «today» for «not after today», the hour for the «night» hint, and the instant a session ended for the «late» hint.

const ZONE = "Asia/Jerusalem";
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** { date: "YYYY-MM-DD", hour, minute } of an instant in the school's zone. */
function localParts(ms) {
  const p = Object.fromEntries(FMT.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { date: p.year + "-" + p.month + "-" + p.day, hour: Number(p.hour), minute: Number(p.minute) };
}
const todayLocal = ms => localParts(ms).date;

/** The instant of a local date and "HH:MM" in the school's zone (the zone's offset at that moment, found by one correction). */
function localToEpoch(date, time) {
  const [y, mo, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const p = localParts(guess);
  const asUtc = Date.UTC(Number(p.date.slice(0, 4)), Number(p.date.slice(5, 7)) - 1, Number(p.date.slice(8, 10)), p.hour, p.minute);
  return guess - (asUtc - guess);
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutesOf = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

module.exports = { ZONE, localParts, todayLocal, localToEpoch, TIME_RE, minutesOf };
