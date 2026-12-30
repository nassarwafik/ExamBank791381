// NET (docs/enterprise-net-excellence.md) — blocks added to book 791381 by the excellence programme live in this folder, one file per
// phase, and are placed into the module by page and by the block they follow. The module file keeps the book and its first enrichment
// as they were: no id moves, and nothing of the book is edited.
import type { ContentBlock, ContentModule } from "../../types";

/** `after` names the block the new ones follow; without it they end the page. `before` puts them ahead of a block. */
export interface Extra { page: string; after?: string; before?: string; blocks: ContentBlock[] }

/** The module with the extra blocks in place, each marked `revision`: a study aid, never a source of the assistant (its index is shared by all
 *  the books and full). A page or a block that is not there throws: a silent miss would lose a lesson. */
export function enrich(module: ContentModule, extras: readonly Extra[]): ContentModule {
  const left = new Set(extras.filter(x => x.page.startsWith(module.id + "-")));
  const out: ContentModule = {
    ...module,
    lessons: module.lessons.map(lesson => ({
      ...lesson,
      pages: lesson.pages.map(page => {
        const mine = [...left].filter(x => x.page === page.id);
        if (!mine.length) return page;
        const blocks = [...page.blocks];
        for (const x of mine) {
          left.delete(x);
          const anchor = x.after ?? x.before;
          const at = anchor === undefined ? blocks.length - 1 : blocks.findIndex(b => b.id === anchor);
          if (at < 0) throw new Error(`enrich: no block ${anchor} on ${page.id}`);
          blocks.splice(x.before !== undefined ? at : at + 1, 0, ...x.blocks.map(b => ({ ...b, revision: true as const })));
        }
        return { ...page, blocks };
      }),
    })),
  };
  if (left.size) throw new Error("enrich: no page " + [...left].map(x => x.page).join(", "));
  return out;
}
