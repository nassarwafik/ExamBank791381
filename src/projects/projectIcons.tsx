// PC1 — the topic icon on a project's cover. Networks and web reuse the learning library's glyphs (courseIcons.tsx); a
// database and the generic project are drawn here in the same outline style (24×24 grid, stroke = currentColor), so the
// card's tone colours them. Decorative: always rendered inside an `aria-hidden` cover.
import type { SVGProps } from "react";
import CourseIcon from "../learning/courseIcons";
import type { ProjectLookIcon } from "./projectLook";

type Props = SVGProps<SVGSVGElement> & { icon: ProjectLookIcon; size?: number };

export default function ProjectIcon({ icon, size = 24, ...rest }: Props) {
  if (icon === "network" || icon === "web") return <CourseIcon icon={icon} size={size} data-project-icon={icon} {...rest} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" data-project-icon={icon} {...rest}>
      {icon === "database" ? (
        // A database: three stacked discs.
        <>
          <ellipse cx="12" cy="5.4" rx="7.2" ry="2.6" />
          <path d="M4.8 5.4v13.2c0 1.4 3.2 2.6 7.2 2.6s7.2-1.2 7.2-2.6V5.4" />
          <path d="M4.8 9.8c0 1.4 3.2 2.6 7.2 2.6s7.2-1.2 7.2-2.6M4.8 14.2c0 1.4 3.2 2.6 7.2 2.6s7.2-1.2 7.2-2.6" />
        </>
      ) : (
        // A project: a clipboard of stages, two ticked and one open.
        <>
          <rect x="4.8" y="4.4" width="14.4" height="17" rx="2.2" />
          <rect x="8.6" y="2.6" width="6.8" height="3.6" rx="1.2" />
          <path d="m8 10.4 1.4 1.4 2.4-2.4M8 15.4l1.4 1.4 2.4-2.4M14 10.8h2.4M14 15.8h2.4" />
        </>
      )}
    </svg>
  );
}
