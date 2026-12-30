// CF1 — a choice text of the reader in its own direction isolate; the rule and its reasons are in ./choiceDirection.ts.
import type { ReactNode } from "react";
import AddressText from "./AddressText";
import { choiceTextDir } from "./choiceDirection";

/** A choice text in its own direction isolate. */
export default function ChoiceText({ text, children }: { text: string; children?: ReactNode }) {
  return <bdi className="learning-reader-choicetext" dir={choiceTextDir(text)}>{children ?? <AddressText text={text} />}</bdi>;
}
