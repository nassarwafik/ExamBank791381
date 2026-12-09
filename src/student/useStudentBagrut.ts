import { useCallback, useEffect, useState } from "react";
import { cardOfAnswer, type StudentBagrutCard } from "./studentBagrutView";

// BGR6 — «بطاقتي في البجروت»: the ONE read of the student's own Bagrut card (GET /api/student-bagrut). The request names nothing but
// the session: the server decides who the student is and whether there is a card.
export type StudentBagrutState = {
  /** The card of the CURRENT session, or null: none, not read yet, or the read failed. */
  card: StudentBagrutCard | null;
  /** True when the last re-read failed: the card shown is the last one read, and the page says so. */
  stale: boolean;
  /** Read again (opening the page does): a grade entered since shows without signing in again. */
  reload: () => void;
  /** BGR19 — whether the CURRENT session's first read has come back (a card, none, or a failure). Until then «بجروتي+» is undecided. */
  ready: boolean;
};

/** Read once when the portal opens (like every other section), and again when asked. */
export function useStudentBagrut(token: string): StudentBagrutState {
  const [load, setLoad] = useState<{ token: string; card: StudentBagrutCard | null; stale: boolean } | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let card: StudentBagrutCard | null | undefined;
      try {
        const r = await fetch("/api/student-bagrut", { headers: { "x-student-token": token, Authorization: "Bearer " + token } });
        card = r.ok ? cardOfAnswer(await r.json()) : undefined;
      } catch { card = undefined; }
      // An answer that arrives after a newer read began (or after the session changed) is dropped: the newer one decides.
      if (cancelled) return;
      // A failed read never erases a card this session already read, and never invents one.
      setLoad(prev => (card === undefined ? { token, card: prev && prev.token === token ? prev.card : null, stale: Boolean(prev && prev.token === token && prev.card) } : { token, card, stale: false }));
    })();
    return () => { cancelled = true; };
  }, [token, nonce]);
  const reload = useCallback(() => setNonce(n => n + 1), []);
  // Only an answer for the CURRENT session is shown (a previous session's card never appears in a new one).
  const mine = load && load.token === token ? load : null;
  return { card: mine ? mine.card : null, stale: mine ? mine.stale : false, reload, ready: Boolean(mine) };
}
