// Type declarations so the web app's (strict TypeScript) screen tests can drive the REAL «بجروتي+» handlers on the in-memory platform
// without suppressions. Only what those tests use is declared; runtime behaviour lives in bagrut-platform.js.
export type BagrutReply = { status: number; jsonBody: Record<string, unknown> };
export type BagrutPlatform = {
  mem: { getJson: (name: string) => Record<string, unknown> | null; setJson: (name: string, value: unknown) => void; names: (prefix: string) => string[] };
  clock: { t: number };
  deps: unknown;
  owner: string;
  token: Record<string, string>;
  signIn: (id: string) => string;
};
export const ALIA: string, BASIL: string, CARMEL: string, DANA: string;
export const NAMES: Record<string, string>;
export const T0: number;
export function platform(hooks?: Record<string, unknown>): BagrutPlatform;
export function own(p: BagrutPlatform, action: string, body?: unknown): Promise<BagrutReply>;
export function cohortWithCoordinator(p: BagrutPlatform): Promise<{ cohortId: string; secret: Uint8Array }>;
export function activateSeedRules(p: BagrutPlatform, cohortId: string, patch?: (rules: Record<string, unknown>) => Record<string, unknown>): Promise<string>;
export function snapshot(mem: BagrutPlatform["mem"], skip?: string[]): string;
