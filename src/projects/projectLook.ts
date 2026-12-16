// PC1 — each registered project's look on its cards (owner request 2026-12-16): a topic icon and a tone from the design
// system's book palette, the same palette as the learning library's book cards (BC1). Presentation only: a static table
// keyed by the project code; a project it does not name keeps the generic project icon in the primary colour. Nothing is
// read from the API, and nothing about the project's tracks, stages or access depends on it.
import type { LearningCourseTone } from "../learning/catalog";

export type ProjectLookIcon = "network" | "web" | "database" | "project";
export type ProjectLook = { icon: ProjectLookIcon; tone?: LearningCourseTone; topic: string };

const LOOKS: Record<string, ProjectLook> = {
  // Networks: the book's chapters and the Packet Tracer network (the 791381 book's tone).
  "794589": { icon: "network", tone: "blue", topic: "شبكات" },
  // Web languages: the book and the Visual Studio site (the 883589 book's tone).
  "883589": { icon: "web", tone: "rose", topic: "تطبيقات ويب" },
  // Databases: the book and the Access database.
  "899373": { icon: "database", tone: "amber", topic: "قواعد بيانات" }
};

/** The project's card look; an unknown project gets the generic project icon and no tone (the primary colour). */
export function projectLook(projectCode: string): ProjectLook {
  return LOOKS[projectCode] ?? { icon: "project", topic: "" };
}

/** A word's first letter; the Arabic article «ال» is skipped («المصري» → «م»). */
function initialOf(word: string): string {
  const letters = Array.from(word);
  return (letters.length > 3 && letters[0] === "ا" && letters[1] === "ل" ? letters[2] : letters[0]) || "";
}

/** Up to two initials of a student's display name, for the decorative avatar on a student card («أحمد نصار» → «أن»). */
export function nameInitials(displayName: string): string {
  const words = String(displayName || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return initialOf(words[0]) + (words.length > 1 ? initialOf(words[words.length - 1]) : "");
}
