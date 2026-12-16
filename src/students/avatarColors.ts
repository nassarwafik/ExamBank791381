// Roster polish R1 — the roster's letter-avatar colours (no React; StudentAvatar paints with them).

/**
 * Roster polish R1 — the colours of the letter avatars, so a class is not a column of identical circles. Each one keeps a white
 * letter readable (contrast ≥ 4.5:1, pinned by rosterPolish.r1.test.tsx) in the light and the dark theme.
 */
export const AVATAR_COLORS: readonly string[] = ["#5b21b6", "#1d4ed8", "#0f766e", "#b45309", "#be123c", "#15803d", "#a21caf", "#0369a1"];

/** A student's avatar colour: stable for the same id (a small string hash), spread over the palette. */
export function avatarColorFor(studentId: string): string {
  let hash = 0;
  for (const ch of String(studentId ?? "")) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
