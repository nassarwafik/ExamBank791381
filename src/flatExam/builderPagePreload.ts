// H2-5 (docs/enterprise-h2-5-page-components.md) — the preload of the builder page's chunk, started with the teacher's shell and
// waited for with it (../shell/teacherAppShellPreload). A module of its own, without components. Deliberately a PLAIN import(): a failed preload is silent and
// never reloads the page; the gate's lazy path then keeps the one-shot stale-chunk recovery.
import type { ComponentProps, ComponentType } from "react";
import type TeacherBuilderPageComponent from "./TeacherBuilderPage";

export type TeacherBuilderPageProps = ComponentProps<typeof TeacherBuilderPageComponent>;
type Module = { default: ComponentType<TeacherBuilderPageProps> };

let loaded: Module["default"] | null = null;
/** `load` is the import boundary (tests count / fail it there); never rejects. */
export async function preloadBuilderPage(load: () => Promise<Module> = () => import("./TeacherBuilderPage")): Promise<void> {
  if (loaded) return;
  try { loaded = (await load()).default; } catch { /* left to the page's own first use */ }
}
/** The loaded page, or null while it is not loaded. */
export const loadedBuilderPage = () => loaded;
