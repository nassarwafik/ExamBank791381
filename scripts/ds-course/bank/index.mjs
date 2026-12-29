// DS3 — the exercise bank of each unit, placed as the additions of ../extra are.
import u00 from "./u00.mjs";
import u01 from "./u01.mjs";
import u02 from "./u02.mjs";
import u03 from "./u03.mjs";
import u04 from "./u04.mjs";
import u05 from "./u05.mjs";
import u06 from "./u06.mjs";
import u07 from "./u07.mjs";
import u08 from "./u08.mjs";
import { ADD, XNOTE } from "../dsl.mjs";

/** DS6: the book's «أسئلة وتمارين» stay the unit's last lesson (its last page is what the course's links open), so the bank says where to begin. */
const START = ADD("d90", XNOTE("بأي شيء تبدأ؟", "التمارين هنا للكتابة من الصفر. إذا لم تكن واثقًا بعد، فابدأ بدرس «أسئلة وتمارين» الذي يأتي بعد البنك: فيه أسئلة تتبّع محلولة. ثم ارجع إلى هنا، وتقدّم من المستوى الأسهل إلى مستوى البجروت."));
const first = x => (x.lesson?.num === 95 ? { ...x, lesson: { ...x.lesson, pages: x.lesson.pages.map((p, i) => (i ? p : { ...p, blocks: [START, ...p.blocks] })) } } : x);
export const BANKS = [u00, u01, u02, u03, u04, u05, u06, u07, u08].map(b => b.map(first));
