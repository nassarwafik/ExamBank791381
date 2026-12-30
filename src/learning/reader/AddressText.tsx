// NET7 — a full IPv6 address is one word of 39 characters. On a phone it was cut inside a group («…0000:00» / «01:0000…»), and the learner
// who counts the digits of each group read two groups. Here it may break after a colon only: the break is a <wbr>, which is not text, so a
// copied address stays as it was typed. Any other text is returned as it is.
import { Fragment, type ReactNode } from "react";

const FULL_IPV6 = /\b((?:[\da-f]{1,4}:){7}[\da-f]{1,4})\b/i;

export default function AddressText({ text }: { text: string }): ReactNode {
  if (!FULL_IPV6.test(text)) return text;   // served content may lack a text: nothing is drawn, as before
  return text.split(FULL_IPV6).map((part, i) => (i % 2 ? (
    <span key={i} className="learning-reader-address" dir="ltr">{part.match(/\w+:?/g)!.map((group, k) => <Fragment key={k}>{k > 0 && <wbr />}{group}</Fragment>)}</span>
  ) : part));
}
