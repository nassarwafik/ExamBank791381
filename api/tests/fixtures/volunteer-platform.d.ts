// Type declarations so the web app's (strict TypeScript) screen tests can drive the REAL «تطوعي+» handlers on the in-memory platform
// without suppressions. Only what those tests use is declared; runtime behaviour lives in volunteer-platform.js.
export type VolunteerReply = { status: number; jsonBody: Record<string, unknown> };
export type VolunteerPlatform = {
  mem: { getJson: (name: string) => Record<string, unknown> | null; setJson: (name: string, value: unknown) => void; store: Map<string, unknown> };
  clock: { t: number };
  deps: unknown;
  owner: Record<"fresh" | "stale", string>;
  token: Record<string, string>;
  signIn: (id: string) => string;
};
export const OFFI: string, ALIA: string, BASIL: string, EMAD: string, DANA: string;
export const NAMES: Record<string, string>;
export const SCHOOL: string, OTHER_SCHOOL: string;
export const T0: number;
export const YEAR: { label: string; startsOn: string; endsOn: string };
export function platform(hooks?: Record<string, unknown>): VolunteerPlatform;
export function own(p: VolunteerPlatform, action: string, body?: unknown, which?: "fresh" | "stale"): Promise<VolunteerReply>;
export function mfa(p: VolunteerPlatform, who: string, action: string, body?: unknown): Promise<VolunteerReply>;
export function asStudent(p: VolunteerPlatform, studentId: string, action?: string, body?: unknown): Promise<VolunteerReply>;
export function studentToken(p: VolunteerPlatform, studentId: string): string;
export function centerWithOfficer(p: VolunteerPlatform): Promise<{ centerId: string; secret: Uint8Array }>;
export function stepUp(p: VolunteerPlatform, secret: Uint8Array): Promise<VolunteerReply>;
export function approvedPlace(p: VolunteerPlatform, centerId: string, extra?: Record<string, unknown>): Promise<{ placeId: string; code: string; orgId: string }>;
export function publishTemplates(p: VolunteerPlatform, centerId: string, targets?: string[]): Promise<void>;
