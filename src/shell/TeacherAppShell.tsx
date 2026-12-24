import { BRAND_NAME, BRAND_TAGLINE } from "../brand";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import PageHeader from "../ui/PageHeader";
import IconButton from "../ui/IconButton";
import VisuallyHidden from "../ui/VisuallyHidden";
import BrandMark from "../ui/BrandMark";
import useFocusTrap from "../ui/useFocusTrap";
import {
  IconHome, IconDashboard, IconStudents, IconAssignments, IconProjects, IconReports, IconBuilder, IconUpload, IconAudit,
  IconBank, IconBook, IconSparkles, IconLogout, IconUser, IconMenu, IconClose, IconSidebar, IconMail, IconCheck, IconDownload, IconGraduation, IconHeart } from "../icons";
import {
  NAV_LABELS, HOME_NAV, EXAM_BANK_GROUP_LABEL, EXAM_BANK_HEAD, EXAM_BANK_NAV, FOOTER_NAV, PRIMARY_NAV, PRIMARY_SECTIONS, EXAM_SECTION_LABEL, ACCOUNT_SECTION_LABEL, BAGRUT_NAV, BAGRUT_SECTION_LABEL, VOLUNTEER_NAV, VOLUNTEER_SECTION_LABEL,
  activeNavId, breadcrumbFor, pageTitleFor, type TeacherNavId, type TeacherNavState
} from "./teacherNav";
import TeacherIdentity from "../teacher/TeacherIdentity";
import { navAllowed, firstAllowed, type TeacherAccessView } from "./teacherAccess";
import { alertsText, alertsTotal } from "../bagrutScreens/bagrutEntry";   // BGR52
import QuickNavSearch from "./QuickNavSearch";
import TrialNotice, { type TeacherTrialView } from "./TrialNotice";
import ThemeSwitch from "../ui/ThemeSwitch";
import SchoolBadge from "../ui/SchoolBadge";
import type { SchoolBadgeView } from "./schoolIdentity";
import { DARK_MODE_RELEASED } from "../ui/themePreference";
import type { TeacherProfile } from "../teacher/teacherProfile";
import { startTeacherAppearance } from "../teacher/teacherAppearance";   // Tadris+ P8-A1
import { arrangeSections, bottomBarItems, useTeacherNavLayout } from "./navLayout";   // Tadris+ P8-B2a
import { TeacherAccessContext } from "./teacherAccessContext";
import { useDeferredInstallEntry } from "../pwa/useDeferredInstallEntry";   // PWA-INSTALL-ALL
import "../ui/ui.css";
import "../ui/kit.css";
import "../shell.css";
import "./teacher-nav-21e.css";
import "./bottom-bar.css";   // Tadris+ P8-B2a

// UX-2 — Teacher App Shell. Consumes the existing navigation state (App.tsx owns it) and renders: skip link,
// sidebar (expanded ≥1280 / compact rail 1024–1279 / drawer <1024, plus a manual compact toggle), page header
// with breadcrumb + <h1>, footer navigation (audit, logout). No data fetching, no routing authority.
// UX-R2 — the redesign's light chrome: a full-width top bar above the sidebar and the page column holds the menu toggles
// (manual compact rail on desktop, the drawer below 1024), the brand, a «لوحة المتابعة» home pill, the quick navigation
// field and the teacher identity; the sidebar below it is white with hairline-separated groups.
const ICONS: Record<TeacherNavId, (p: { size?: number }) => ReactNode> = {
  home: IconHome, dashboard: IconDashboard, learning: IconBook, students: IconStudents, assignments: IconAssignments, messages: IconMail, projects: IconProjects,
  reports: IconReports, games: IconSparkles, bank: IconBank, builder: IconBuilder, import: IconUpload, reviews: IconCheck, audit: IconAudit, bagrut: IconGraduation, volunteer: IconHeart
};
/** Phase 8B — every teacher page title carries its destination's sidebar icon (the ONE central ICONS mapping; the
 *  icon is decorative — PageHeader hides it from assistive technology, so the <h1> text stays the only name). */
function pageIcon(id: TeacherNavId): ReactNode {
  const Icon = ICONS[id];
  return <Icon size={22} />;
}
const DESKTOP_QUERY = "(min-width: 1024px)";
/** Tadris+ P8-B2a — the bottom bar's short labels (a phone has room for one or two words). */
const BOTTOM_LABELS: Partial<Record<TeacherNavId, string>> = { dashboard: "المتابعة", learning: "المواد", students: "الطلاب", games: "الألعاب" };

type Props = {
  nav: TeacherNavState;
  projectReadyTotal: number;
  /** Phase P6 — stages the students marked as done that wait for the teacher's confirmation (counted in the same badge). */
  projectSelfReportedTotal?: number;
  /** Phase 5D — unread student replies (server-derived; App owns it). `capped` → "99+". */
  messageUnread?: { total: number; capped: boolean };
  displayName: string;
  /** Teacher identity (self-profile): the sidebar shows the photo / preset icon + name and opens the profile dialog. */
  identity?: { token: string; profile: TeacherProfile | null; onProfileChange: (p: TeacherProfile) => void };
  onNavigate: (id: TeacherNavId) => void;
  onLogout: () => void;
  /** Tadris+ P3-C — the server-resolved access (null = not known yet / not limited: everything shown, as before). */
  access?: TeacherAccessView | null;
  onRetryAccess?: () => void;
  /** Trial accounts — the teacher's own trial end (server-decided), or null for a permanent account. */
  trial?: TeacherTrialView | null;
  /** Tadris+ P4-C — the teacher's school (name + loaded logo), shown beside the brand; null / absent = nothing (as before). */
  school?: SchoolBadgeView | null;
  /** BGR5 — the account has a layer or a homeroom class in «بجروتي+» (the server's answer). Absent / false: the destination is not offered. */
  bagrut?: boolean;
  /** BGR52 — the teacher's own due Bagrut tasks, open review requests (BGR57) and near exams (numbers only; the server's answer). */
  bagrutAlerts?: { due: number; reviews?: number; exams: number; days: number } | null;
  /** TV9 — the account is an officer, a homeroom teacher or a project supervisor in «تطوعي+» (the server's answer). Absent / false: not offered. */
  volunteer?: boolean;
  children: ReactNode;
};

export default function TeacherAppShell({ nav, projectReadyTotal, projectSelfReportedTotal = 0, messageUnread, displayName, identity, onNavigate, onLogout, access = null, onRetryAccess, trial = null, school = null, bagrut = false, bagrutAlerts = null, volunteer = false, children }: Props) {
  const [compact, setCompact] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const active = activeNavId(nav);
  // Hotfix — a page switch starts at the top. Without it the new page kept the document's old offset: on a phone, opening a page from
  // the menu could land mid-page (the offset the tap left, then followed by the browser while the page loaded). Only a REAL change of
  // destination resets it: the first render (a reload keeps the browser's position), a re-render and a cancelled navigation do not.
  const shownDestination = useRef(active);
  useEffect(() => {
    if (shownDestination.current === active) return;
    shownDestination.current = active;
    if (typeof window.scrollTo === "function") window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [active]);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  // Tadris+ P8-A1 — the teacher's palette / density (their account; a device copy first) on <html> while this shell is open only.
  const appearanceToken = identity ? identity.token : "";
  useEffect(() => (appearanceToken ? startTeacherAppearance(appearanceToken) : undefined), [appearanceToken]);
  // 21E.0 audit F16 (21E.1 slice 2) — when the teacher dismisses the phone menu (Escape, the backdrop or «إغلاق القائمة»), keyboard
  // focus goes back to the «القائمة» button that opens it. The trap alone restored whatever was focused when the drawer OPENED, which is
  // <body> whenever the tap did not focus the button (WebKit, scripted clicks) — focus was lost. Navigating to a page and the drawer
  // closing because the window became desktop-sized keep their behaviour.
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // Tadris+ P8-B2a — the phone's bottom bar opens the same menu from «المزيد»; focus returns to the button that opened it.
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const openedFrom = useRef<"menu" | "more">("menu");
  const returnFocusToMenu = useRef(false);
  const dismissDrawer = useCallback(() => { returnFocusToMenu.current = true; setDrawerOpen(false); }, []);
  useEffect(() => {
    if (drawerOpen || !returnFocusToMenu.current) return;
    returnFocusToMenu.current = false;
    (openedFrom.current === "more" ? moreButtonRef.current : menuButtonRef.current)?.focus();
  }, [drawerOpen]);
  // PWA-INSTALL-ALL — «تثبيت التطبيق» in the account group (the sidebar on a computer, the «المزيد» menu on a phone) while the app is
  // not installed: the student bar's own behaviour. The guidance dialog (its own lazy chunk: this shell loads at startup) lives at the shell's root, so it stays when the phone menu closes.
  const install = useDeferredInstallEntry();
  // Tadris+ P8-B2a — the teacher's own order of the sidebar (their account; owner decision §19.31). Presentation only.
  const { layout: navLayout } = useTeacherNavLayout();

  // The drawer exists only below the shell breakpoint (CSS hides its trigger above it); opening is refused on
  // desktop so the fixed rail can never become a modal dialog.
  function openDrawer(from: "menu" | "more" = "menu") {
    if (typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_QUERY).matches) return;
    openedFrom.current = from;
    setDrawerOpen(true);
  }
  // Drawer lifecycle: lock body scroll while open; close automatically when the viewport grows to desktop
  // (the sidebar becomes the fixed rail again, so an open "dialog" would otherwise keep trapping focus).
  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mq = typeof window.matchMedia === "function" ? window.matchMedia(DESKTOP_QUERY) : null;
    const onChange = (e: { matches: boolean }) => { if (e.matches) closeDrawer(); };
    mq?.addEventListener("change", onChange);
    return () => { document.body.style.overflow = previousOverflow; mq?.removeEventListener("change", onChange); };
  }, [drawerOpen, closeDrawer]);
  useFocusTrap(asideRef, drawerOpen, dismissDrawer);

  function navigate(id: TeacherNavId) { onNavigate(id); setDrawerOpen(false); }

  // BGR52 — the number of the «بجروتي+» button; on a phone that button is inside «المزيد», so «المزيد» carries it too.
  const bagrutNumber = bagrut && bagrutAlerts && alertsTotal(bagrutAlerts) > 0 ? bagrutAlerts : null;
  function navButton(id: TeacherNavId, variant: "" | "group-head" | "child" = "") {
    if (!navAllowed(id, access)) return null;                               // P3-C: a tool not enabled for this teacher is not offered
    const Icon = ICONS[id];
    const isActive = id === active;
    const badge = id === "projects" ? Math.max(0, projectReadyTotal) + Math.max(0, projectSelfReportedTotal) : 0;
    const unread = id === "messages" && messageUnread && messageUnread.total > 0 ? messageUnread : null;
    const alerts = id === BAGRUT_NAV ? bagrutNumber : null;
    return (
      <button
        key={id}
        type="button"
        className={"eb-nav-link" + (isActive ? " is-active" : "") + (variant === "group-head" ? " eb-nav-group-head" : variant === "child" ? " eb-nav-child" : "")}
        aria-current={isActive ? "page" : undefined}
        title={alerts ? NAV_LABELS[id] + " — " + alertsText(alerts, alerts.days) : NAV_LABELS[id]}
        onClick={() => navigate(id)}
      >
        <Icon size={20} />
        <span className="eb-nav-label">{NAV_LABELS[id]}</span>
        {badge > 0 && (
          <span className="eb-nav-badge">
            {badge}
            <VisuallyHidden>{projectSelfReportedTotal > 0 ? " مراحل بانتظار الفحص أو التأكيد" : " مراحل بانتظار الفحص"}</VisuallyHidden>
          </span>
        )}
        {alerts && (
          <span className="eb-nav-badge">
            {alertsTotal(alerts)}
            <VisuallyHidden>{" — " + alertsText(alerts, alerts.days)}</VisuallyHidden>
          </span>
        )}
        {unread && (
          <span className="eb-nav-badge">
            {unread.capped ? "99+" : unread.total}
            <VisuallyHidden> رسائل جديدة</VisuallyHidden>
          </span>
        )}
      </button>
    );
  }

  // Phase 21E main navigation — a labelled section: a visible label that also names the group for assistive technology (the
  // compact rail hides the label visually, never from the accessibility tree).
  function section(id: string, label: string, body: ReactNode, extraClass = "") {
    if (Array.isArray(body) && body.every(b => !b)) return null;              // P3-C: a section with nothing to offer is not shown
    const labelId = "eb-nav-section-" + id;
    return (
      <div key={id} className={"eb-nav-section" + extraClass} role="group" aria-labelledby={labelId}>
        <p id={labelId} className="eb-nav-section-label">{label}</p>
        {body}
      </div>
    );
  }

  // (an unavailable access offers no destination at all — navAllowed — so no bottom bar either)
  const bottomItems = bottomBarItems(navLayout, access);
  // BGR5 — «بجروتي+» is offered (sidebar and quick search) only to an account the server says has a scope in it.
  const destinations = (Object.keys(ICONS) as TeacherNavId[]).filter(id => navAllowed(id, access) && (id !== BAGRUT_NAV || bagrut) && (id !== VOLUNTEER_NAV || volunteer)).map(id => ({ id, label: NAV_LABELS[id] }));
  const examItems = [EXAM_BANK_HEAD, ...EXAM_BANK_NAV].filter(id => navAllowed(id, access));
  const homeTarget = firstAllowed([...PRIMARY_NAV, EXAM_BANK_HEAD, ...EXAM_BANK_NAV, ...FOOTER_NAV], access);
  // P3-C — a destination reached by a deep link, a reload or a stale state is guarded too (the server refuses it anyway).
  let content: ReactNode = children;
  if (access && access.status === "unavailable") {
    content = (
      <div className="eb-access-state" role="alert">
        <h2>تعذر تحميل صلاحياتك</h2>
        <p>لا تُعرض أدوات المنصة قبل التحقق من صلاحيات حسابك. حاول مرة أخرى بعد لحظات.</p>
        {onRetryAccess && <button type="button" className="eb-button is-primary" onClick={onRetryAccess}>إعادة المحاولة</button>}
      </div>
    );
  } else if (!navAllowed(active, access)) {
    content = (
      <div className="eb-access-state" role="status">
        <h2>هذه الأداة غير مفعّلة لحسابك</h2>
        <p>«{NAV_LABELS[active]}» ليست ضمن صلاحياتك. إن احتجتها فتواصل مع إدارة المنصة.</p>
        {homeTarget && <button type="button" className="eb-button is-primary" onClick={() => navigate(homeTarget)}>الذهاب إلى «{NAV_LABELS[homeTarget]}»</button>}
      </div>
    );
  }
  const crumbs = breadcrumbFor(nav).map(c => ({ label: c.label, onSelect: c.navId ? () => onNavigate(c.navId as TeacherNavId) : undefined }));

  return (
    // Tadris+ P8-B2a — the shell provides its access to everything it renders (the top bar's profile dialog included).
    <TeacherAccessContext.Provider value={access}>
    <div className={"builder-page eb-shell" + (compact ? " is-compact" : "") + (drawerOpen ? " is-drawer-open" : "")} dir="rtl">
      <a className="eb-skip-link" href="#eb-main">تجاوز إلى المحتوى</a>
      <header className="eb-topbar">
        <IconButton
          label={compact ? "توسيع القائمة" : "طيّ القائمة"}
          icon={<IconSidebar size={20} />}
          aria-pressed={compact}
          onClick={() => setCompact(v => !v)}
          className="eb-compact-toggle"
        />
        <IconButton
          ref={menuButtonRef}
          label="القائمة"
          icon={<IconMenu size={20} />}
          aria-expanded={drawerOpen}
          aria-controls="eb-sidebar"
          onClick={() => openDrawer("menu")}
          className="eb-drawer-toggle"
        />
        <div className="eb-brand">
          <span className="eb-brand-mark" aria-hidden="true"><BrandMark size={32} /></span>
          <span className="eb-brand-text"><bdi dir="ltr">{BRAND_NAME}</bdi><small>{BRAND_TAGLINE}</small></span>
        </div>
        {school && <SchoolBadge name={school.name} logoUrl={school.logoUrl} />}
        {/* The home pill opens the welcome page (TeacherHome) — the same page the teacher lands on after signing in. */}
        {navAllowed(HOME_NAV, access) && (
          <button type="button" className={"eb-topbar-pill" + (active === HOME_NAV ? " is-active" : "")} aria-current={active === HOME_NAV ? "page" : undefined} onClick={() => navigate(HOME_NAV)}>
            <IconHome size={16} />{NAV_LABELS.home}
          </button>
        )}
        <QuickNavSearch destinations={destinations} onNavigate={id => navigate(id as TeacherNavId)} className="eb-topbar-search" />
        <div className="eb-topbar-actions">
          {/* UX-R18a — the dark-mode toggle (moon / sun), on this device; released in UX-R18c2. */}
          {DARK_MODE_RELEASED && <ThemeSwitch className="eb-topbar-theme" />}
          {identity
            ? <TeacherIdentity token={identity.token} profile={identity.profile} sessionDisplayName={displayName} onProfileChange={identity.onProfileChange} compact size={44} />
            : <div className="eb-topbar-user" title={displayName}><IconUser size={16} /><span>{displayName}</span></div>}
        </div>
      </header>
      {drawerOpen && <div className="eb-drawer-backdrop" aria-hidden="true" onClick={dismissDrawer} />}
      <aside
        id="eb-sidebar"
        ref={asideRef}
        className="eb-sidebar"
        aria-label="التنقل الرئيسي"
        role={drawerOpen ? "dialog" : undefined}
        aria-modal={drawerOpen ? true : undefined}
      >
        {drawerOpen && (
          <div className="eb-sidebar-top">
            <span className="eb-sidebar-title"><bdi dir="ltr">{BRAND_NAME}</bdi></span>
            <IconButton label="إغلاق القائمة" icon={<IconClose size={18} />} onClick={dismissDrawer} className="eb-drawer-close" />
          </div>
        )}
        <nav className="eb-nav" aria-label="الأقسام">
          {arrangeSections(navLayout, PRIMARY_SECTIONS).map(s => section(s.id, s.label, s.items.map(id => navButton(id))))}
          {/* UX-6c — the group head is a real destination (Exam Bank management); builder + import stay as its children. */}
          {examItems.length > 0 && section("exams", EXAM_SECTION_LABEL, (
            <div className="eb-nav-group" role="group" aria-label={EXAM_BANK_GROUP_LABEL}>
              {navButton(EXAM_BANK_HEAD, "group-head")}
              {EXAM_BANK_NAV.map(id => navButton(id, "child"))}
            </div>
          ))}
          {bagrut && section("bagrut", BAGRUT_SECTION_LABEL, [navButton(BAGRUT_NAV)])}
          {volunteer && section("volunteer", VOLUNTEER_SECTION_LABEL, [navButton(VOLUNTEER_NAV)])}
        </nav>
        <nav className="eb-nav eb-nav-footer" aria-label="إعدادات وحساب">
          {FOOTER_NAV.map(id => navButton(id))}
          {/* Phase 21E — the account controls at the bottom. UX-R2: who is signed in moved to the top bar; «تسجيل الخروج» stays here. */}
          {section("account", ACCOUNT_SECTION_LABEL, (
            <>
              {install.visible && (
                <button type="button" className="eb-nav-link eb-install-nav" title="تثبيت التطبيق" disabled={install.busy} onClick={() => { setDrawerOpen(false); install.start(); }}>
                  <IconDownload size={18} /><span className="eb-nav-label">تثبيت التطبيق</span>
                </button>
              )}
              <button type="button" className="eb-nav-link eb-logout app-sidebar-logout" title="تسجيل الخروج" onClick={onLogout}>
                <IconLogout size={18} /><span className="eb-nav-label">تسجيل الخروج</span>
              </button>
            </>
          ), " eb-nav-account")}
        </nav>
      </aside>
      <div className="app-shell-main eb-shell-main">
        <PageHeader title={pageTitleFor(nav)} icon={pageIcon(active)} breadcrumb={crumbs} />
        <main id="eb-main" className="eb-shell-content" tabIndex={-1}>
          <TrialNotice trial={trial} />
          {content}
        </main>
      </div>
      {/* Tadris+ P8-B2a — the phone's bottom bar (owner decision §19.31): «لوحة المتابعة» and the teacher's first destinations, in their
          order and within their access, then «المزيد» for the full menu. CSS shows it on a phone only; the sidebar is unchanged. */}
      {bottomItems.length > 0 && (
        <nav className="eb-bottom-bar" aria-label="التنقل السريع">
          {bottomItems.map(id => {
            const Icon = ICONS[id];
            return (
              <button key={id} type="button" className={"eb-bottom-link" + (id === active ? " is-active" : "")} aria-current={id === active ? "page" : undefined} onClick={() => navigate(id)}>
                <Icon size={22} /><span className="eb-bottom-label">{BOTTOM_LABELS[id] || NAV_LABELS[id]}</span>
              </button>
            );
          })}
          <button ref={moreButtonRef} type="button" className="eb-bottom-link eb-bottom-more" aria-expanded={drawerOpen} aria-controls="eb-sidebar" onClick={() => openDrawer("more")}>
            <IconMenu size={22} /><span className="eb-bottom-label">المزيد</span>
            {bagrutNumber && <span className="eb-bottom-badge">{alertsTotal(bagrutNumber)}<VisuallyHidden>{" — " + NAV_LABELS[BAGRUT_NAV] + ": " + alertsText(bagrutNumber, bagrutNumber.days)}</VisuallyHidden></span>}
          </button>
        </nav>
      )}
      {install.dialog}
    </div>
    </TeacherAccessContext.Provider>
  );
}
