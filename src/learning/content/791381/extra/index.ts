// NET (docs/enterprise-net-excellence.md) — every block the excellence programme added to book 791381, and the module as it is served:
// the module file (the book and its first enrichment, pinned block by block by the batch tests) with the added blocks in place.
import type { ContentModule } from "../../types";
import { enrich, type Extra } from "./enrich";
import { NET4_A } from "./net4a";
import { NET4_B } from "./net4b";

export const EXTRAS: readonly Extra[] = [...NET4_A, ...NET4_B];

const done = new WeakMap<ContentModule, ContentModule>();
/** The loader of a module of this book: the same object at every call, like a plain import. */
export async function withExtras(body: Promise<{ default: ContentModule }>): Promise<{ default: ContentModule }> {
  const module = (await body).default;
  let full = done.get(module);
  if (!full) done.set(module, full = enrich(module, EXTRAS));
  return { default: full };
}
