// BC1 — the topic icons of the library's book cards (المواد التعليمية). Each book names its icon in the catalog
// (`LearningCourse.icon`); a book without one keeps the open book. Outline style on a 24×24 grid, stroke = currentColor,
// so the card's tone colours them. Presentation only: decorative, always rendered inside an `aria-hidden` cover.
import type { ReactElement, SVGProps } from "react";
import type { LearningCourseIcon } from "./catalog";

type Props = SVGProps<SVGSVGElement> & { icon?: LearningCourseIcon; size?: number };

const GLYPHS: Record<LearningCourseIcon | "book", ReactElement> = {
  // Communication networks: a star topology (a central switch and four hosts) plus one host-to-host link.
  network: (
    <>
      <circle cx="12" cy="12" r="2.6" />
      <circle cx="4.8" cy="5.2" r="2" /><circle cx="19.2" cy="5.2" r="2" />
      <circle cx="4.8" cy="18.8" r="2" /><circle cx="19.2" cy="18.8" r="2" />
      <path d="M6.3 6.6 10.1 10.2M17.7 6.6l-3.8 3.6M6.3 17.4l3.8-3.6M17.7 17.4l-3.8-3.6M6.8 5.2h10.4" />
    </>
  ),
  // Summary sheets: a page with a folded corner and its highlighted lines.
  summary: (
    <>
      <path d="M6 2.8h8.2L19 7.6v13.6H6Z" />
      <path d="M14 2.8v5h5" />
      <path d="M9 12h7M9 15.3h7M9 18.6h4" />
    </>
  ),
  // Programming in C#: «</>».
  code: (
    <>
      <path d="m7.5 7-5 5 5 5M16.5 7l5 5-5 5" />
      <path d="m13.6 4.5-3.2 15" />
    </>
  ),
  // Automata: a start arrow, a state with a self-loop, a transition and an accepting (double-circled) state.
  automata: (
    <>
      <circle cx="7" cy="13.5" r="3.2" />
      <circle cx="18" cy="13.5" r="3.2" /><circle cx="18" cy="13.5" r="1.6" />
      <path d="M10.2 13.5h4.4M12.9 11.8l1.7 1.7-1.7 1.7" />
      <path d="M5.4 10.7C4.2 6.6 9.8 6.6 8.6 10.7" />
      <path d="M1.8 13.5h2" />
    </>
  ),
  // Data structures: a binary tree.
  tree: (
    <>
      <circle cx="12" cy="4.6" r="2.2" />
      <circle cx="6.5" cy="11.8" r="2.2" /><circle cx="17.5" cy="11.8" r="2.2" />
      <circle cx="3.8" cy="19.2" r="2" /><circle cx="9.2" cy="19.2" r="2" /><circle cx="17.5" cy="19.2" r="2" />
      <path d="M10.7 6.4 7.8 10M13.3 6.4l2.9 3.6M5.7 13.9l-1.2 3.4M7.3 13.9l1.2 3.4M17.5 14v3.2" />
    </>
  ),
  // Computer systems (hardware): a processor chip.
  hardware: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
      <path d="M9 2.8V6M12 2.8V6M15 2.8V6M9 18v3.2M12 18v3.2M15 18v3.2M2.8 9H6M2.8 12H6M2.8 15H6M18 9h3.2M18 12h3.2M18 15h3.2" />
    </>
  ),
  // Web languages and databases: a browser window holding markup.
  web: (
    <>
      <rect x="2.8" y="4" width="18.4" height="16" rx="2.5" />
      <path d="M2.8 8.4h18.4" />
      <path d="M5.8 6.2h.01M8.2 6.2h.01M10.6 6.2h.01" />
      <path d="m9.6 11.6-2.4 2.4 2.4 2.4M14.4 11.6l2.4 2.4-2.4 2.4" />
    </>
  ),
  // Bagrut solutions: a clipboard with a tick.
  exam: (
    <>
      <rect x="4.8" y="4.4" width="14.4" height="17" rx="2.2" />
      <rect x="8.6" y="2.6" width="6.8" height="3.6" rx="1.2" />
      <path d="m8.6 13.6 2.4 2.4 4.6-4.8" />
    </>
  ),
  // The default: an open book.
  book: (
    <>
      <path d="M12 6.6C10.2 5.2 7.8 4.6 4.8 4.8v12c3-.2 5.4.4 7.2 1.8 1.8-1.4 4.2-2 7.2-1.8v-12c-3-.2-5.4.4-7.2 1.8Z" />
      <path d="M12 6.6v12" />
    </>
  ),
};

/** The topic icon of a book (its catalog `icon`, else an open book). */
export default function CourseIcon({ icon, size = 24, ...rest }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      data-course-icon={icon ?? "book"}
      {...rest}
    >
      {GLYPHS[icon ?? "book"]}
    </svg>
  );
}
