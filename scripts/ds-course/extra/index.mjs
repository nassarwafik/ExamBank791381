// The enrichment written beside each unit (see `withExtra` in scripts/build-ds-course.mjs): unit number → its additions, then its exercise bank.
import u00 from "./u00.mjs";
import u01 from "./u01.mjs";
import u02 from "./u02.mjs";
import u03 from "./u03.mjs";
import u04 from "./u04.mjs";
import u05 from "./u05.mjs";
import u06 from "./u06.mjs";
import u07 from "./u07.mjs";
import u08 from "./u08.mjs";
import { BANKS } from "../bank/index.mjs";
const OWN = [u00, u01, u02, u03, u04, u05, u06, u07, u08];
export const EXTRA = OWN.map((own, n) => [...own, ...BANKS[n]]);
