import type { BuildStudentRow } from "./bagrutApi";

/** BGR45 — what the building's screens share. */
export function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
export const rowName = (r: BuildStudentRow) => [r.firstName, r.familyName].filter(Boolean).join(" ") || "—";
