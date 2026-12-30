import { useRef, useState } from "react";
import type { LearningActivityProps } from "./engine";
import "./flashcards.css";

type Card = { front: string; back: string };

/** The cards of the block; a card that is not whole is left out, never guessed. */
function readCards(block: LearningActivityProps["block"]): Card[] {
  const cards = (block.config as { cards?: unknown } | undefined)?.cards;
  return Array.isArray(cards) ? cards.filter((c): c is Card => typeof c?.front === "string" && c.front !== "" && typeof c?.back === "string" && c.back !== "") : [];
}

/** A back of several lines (a configuration) keeps them. */
const lines = (back: string): string => back.includes("\n") ? " learning-cards-lines" : "";

/**
 * SNET4 (docs/enterprise-snet4-active-recall.md) — `guided / flashcards / v1`: the learner says the answer, turns the card and tells the card
 * whether they knew it; the ones they did not know come back at the end, until none is left. A self-check, never a mark: nothing is judged,
 * stored or sent. No timers, no network.
 */
export default function FlashcardsActivity({ block, commands, emit }: LearningActivityProps) {
  const cards = readCards(block);
  if (cards.length === 0) return <p className="learning-automaton-empty" role="note">هذه البطاقات غير متوفرة حاليًا.</p>;
  return <Deck key={commands.reset} cards={cards} id={block.id} emit={emit} />;
}

function Deck({ cards, id, emit }: { cards: Card[]; id: string; emit: LearningActivityProps["emit"] }) {
  const [queue, setQueue] = useState(() => cards.map((_, i) => i));
  const [turned, setTurned] = useState(false);
  const [again, setAgain] = useState<ReadonlySet<number>>(new Set());   // the cards that were not known at first sight
  const card = useRef<HTMLDivElement>(null);   // the pressed button goes away with each step, so the focus moves to the card
  const [all, setAll] = useState(false);
  const known = cards.length - queue.length;

  const answer = (knew: boolean) => {
    const [now, ...rest] = queue;
    setQueue(knew ? rest : [...rest, now]);
    if (!knew) setAgain(new Set(again).add(now));
    setTurned(false);
    card.current?.focus();
    emit({ type: "interaction", activityId: id, name: "card-turned" });
  };

  return (
    <div className="learning-cards">
      <p className="learning-cards-count">عرفت {known} من {cards.length}</p>
      {/* one mounted region: the answer and the end of the deck are announced in it, and the focus never falls out of the block */}
      <div className="learning-cards-card" ref={card} tabIndex={-1} role="group" aria-label="البطاقة" aria-live="polite">
        {queue.length > 0 ? <>
          <p className="learning-cards-front" dir="auto">{cards[queue[0]].front}</p>
          {turned && <p className={"learning-cards-back" + lines(cards[queue[0]].back)} dir="auto">{cards[queue[0]].back}</p>}
        </> : <p>{again.size === 0 ? "ممتاز! عرفت كل البطاقات من أول مرة." : "أنهيت البطاقات. راجع هذه مرة أخرى غدًا:"}</p>}
      </div>
      {queue.length > 0 && (
        <div className="learning-cards-actions">
          {turned ? <>
            <button type="button" className="learning-automaton-btn" onClick={() => answer(true)}>عرفتها</button>
            <button type="button" className="learning-automaton-btn" onClick={() => answer(false)}>أعدها لاحقًا</button>
          </> : <button type="button" className="learning-automaton-btn is-primary" onClick={() => { setTurned(true); card.current?.focus(); }}>أظهر الجواب</button>}
        </div>
      )}
      {(all || (queue.length === 0 && again.size > 0)) && (
        <dl className="learning-cards-list">
          {cards.map((c, i) => (all || again.has(i)) && <div key={i}><dt dir="auto">{c.front}</dt><dd className={lines(c.back).trim() || undefined} dir="auto">{c.back}</dd></div>)}
        </dl>
      )}
      <button type="button" className="learning-automaton-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "أخفِ القائمة" : "اعرض كل البطاقات كقائمة"}</button>
    </div>
  );
}
