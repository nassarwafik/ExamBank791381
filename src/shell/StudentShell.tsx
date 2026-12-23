import { BRAND_NAME, BRAND_TAGLINE } from "../brand";
import { useEffect, type ReactNode } from "react";
import BrandMark from "../ui/BrandMark";
import { IconDownload, IconLogout, IconMail, IconSparkles } from "../icons";
import VisuallyHidden from "../ui/VisuallyHidden";
import NotificationBell, { type NotificationCenterProps } from "../notifications/NotificationBell";
import { useInstallEntry } from "../pwa/useInstallEntry";
import "../pwa/pwa.css";
import ActionMenu from "../ui/ActionMenu";
import ThemeSwitch from "../ui/ThemeSwitch";
import { DARK_MODE_RELEASED } from "../ui/themePreference";
import { clearCopiesAtSignOut, pruneSharedDeviceCopies, signOutQuestionOfSession } from "../student/exam/sharedDevice";   // B3, B4
import { useConfirm } from "../ui/useConfirm";
import "../ui/ui.css";
import "../ui/kit.css";
import "../shell.css";
import SchoolBadge from "../ui/SchoolBadge";
import type { SchoolBadgeView } from "./schoolIdentity";
import { QR_SCAN_HASH } from "../qrLogin/qrRoute";   // Tadris+ QR-2
import { endStudentServerSession } from "../student/studentServerLogout";   // Tadris+ QR-3

// UX-2 — Student shell: the portal's existing top bar (brand + logout, same class hooks so platform.css keeps
// styling it) plus a small identity area (name · class) and the main content container. The top bar is the
// student's only chrome/nav surface, so the Educational Games entry lives here (when `onOpenGames` is given): it
// opens the dedicated Games destination — the games cards are NOT a permanent dashboard section. Phase 5C adds the
// «الرسائل» entry (when `onOpenMessages` is given) with the same dedicated-destination pattern.
// Phase 5D — `messagesUnread` (server-derived, owned by StudentPortal) badges the «الرسائل» entry; hidden at 0.
// Phase 6C/6D — `notifications` (when given) adds the «الإشعارات» bell first in the bar. Its badge is the server's
// UNIFIED count (`notifications.counts.bell` = messages + events); the «الرسائل» badge stays `messagesUnread`
// (message-only). Panel data/counts/navigation belong to StudentPortal.
// Phase 10C — the permanent «تثبيت التطبيق» entry (InstallAppEntry) renders itself only while the app is not
// installed; it is independent of the dashboard install card and of that card's temporary dismissal.
// Phase 12C — `quickNav` (the phone bottom bar, StudentMobileNav) is placed after the content ONLY when StudentPortal
// hands it over (the ordinary main portal); `has-quick-nav` then gives the content its phone-only bottom clearance.
// UX-S1 (docs/enterprise-ux-student-s1.md §2.2) — on a phone (≤ 720px) the bar no longer scrolls sideways with the logout off-screen:
// theme · notifications · messages stay, and «الألعاب التعليمية» / «تثبيت التطبيق» / «تسجيل الخروج» move into the shared ActionMenu
// «المزيد». The desktop bar is unchanged (CSS decides which of the two is shown). Logout is the SAME action from both places, and the
// install dialog lives here (useInstallEntry) so it survives the menu closing.
type Props = { studentName: string; className?: string; sessionToken?: string; onLogout: () => void; onOpenGames?: () => void; onOpenMessages?: () => void; messagesUnread?: { total: number; capped: boolean }; notifications?: NotificationCenterProps; quickNav?: ReactNode; school?: SchoolBadgeView | null; children: ReactNode };

export default function StudentShell({ studentName, className, sessionToken = "", onLogout, onOpenGames, onOpenMessages, messagesUnread, notifications, quickNav, school = null, children }: Props) {
  const install = useInstallEntry();
  // D1 — the explicit logout removes the device copies of unsent exam answers (a 401 keeps them for the next sign-in).
  // B3 (docs/enterprise-shared-device-protection-b3.md §3.3) — on a shared device: the student's OWN copies leave with them, and the
  // sign-out asks first when some still hold answers the server has not received (never a silent loss); every copy no longer needed
  // leaves too; another student's copy that may still be sent stays for that student. When the student's pages open, the copies no
  // longer needed are removed (a sign-in on a school computer finds none of an earlier student's finished attempts).
  // B4 (docs/enterprise-student-device-data-b4.md) — the student's other data on the device (project diagram drafts, «✓ حُلَّ» marks,
  // visited marks, reader position) leaves with the same sign-out; it asks first, too, when a project diagram draft holds a drawing.
  // B5 (docs/enterprise-student-network-lab-draft-b5.md) — so does the student's network-lab draft, asked about when it holds a network.
  // Tadris+ QR-3 — the session also ends on the server (it leaves «الأجهزة المرتبطة» and its token is refused from then on).
  const { confirm, confirmDialog } = useConfirm();
  useEffect(() => { pruneSharedDeviceCopies(); }, []);
  const logout = async () => {
    const question = signOutQuestionOfSession(sessionToken);
    if (question && !(await confirm({ title: "تسجيل الخروج", message: question, confirmLabel: "الخروج وحذفها", cancelLabel: "البقاء", tone: "danger" }))) return;
    clearCopiesAtSignOut(sessionToken); endStudentServerSession(); onLogout();
  };
  // Tadris+ QR-2 — «ربط جهاز آخر بالباركود»: this tab's student session approves a sign-in on another device (the QR page, its own surface).
  const openQrScan = () => { window.location.hash = QR_SCAN_HASH; };
  return (
    <main className={"student-portal eb-student-shell" + (quickNav ? " has-quick-nav" : "")} dir="rtl">
      <header className="student-topbar">
        <div className="student-brand">
          <span className="student-logo" aria-hidden="true"><BrandMark size={43} /></span>
          <div><h1><bdi dir="ltr">{BRAND_NAME}</bdi></h1><p>{BRAND_TAGLINE} — بوابة الطالب للتدريب والواجبات</p></div>
        </div>
        {/* Tadris+ P4-C — the school of the student's teacher (owner decision §19.8); absent = nothing, as before. */}
        {school && <SchoolBadge name={school.name} logoUrl={school.logoUrl} size="lg" />}
        {studentName && (
          <div className="eb-student-identity" aria-label="الطالب الحالي">
            <strong>{studentName}</strong>
            {className && <span>{className}</span>}
          </div>
        )}
        <div className="student-topbar-actions">
          {/* UX-R18a — the dark-mode toggle (moon / sun), on this device; released in UX-R18c2. */}
          {DARK_MODE_RELEASED && <ThemeSwitch className="student-theme" />}
          {notifications && <NotificationBell {...notifications} />}
          {onOpenMessages && (
            <button type="button" className="student-topbar-link eb-student-messages-entry" onClick={onOpenMessages}>
              <IconMail size={16} />الرسائل
              {messagesUnread && messagesUnread.total > 0 && (
                <span className="eb-nav-badge">
                  {messagesUnread.capped ? "99+" : messagesUnread.total}
                  <VisuallyHidden> رسائل غير مقروءة</VisuallyHidden>
                </span>
              )}
            </button>
          )}
          {/* UX-S1 — the phone menu sits BEFORE the wide group in the DOM, so the bar's last control stays «تسجيل الخروج» (6C);
              CSS shows exactly one of the two: the menu at ≤ 720px (pushed to the end with margin-inline-start:auto), the group above. */}
          <ActionMenu label="المزيد" text="المزيد" className="student-topbar-more">
            {onOpenGames && <button type="button" className="eb-menu-item" onClick={onOpenGames}><IconSparkles size={16} />الألعاب التعليمية</button>}
            {install.visible && <button type="button" className="eb-menu-item" disabled={install.busy} onClick={install.start}><IconDownload size={16} />تثبيت التطبيق</button>}
            <button type="button" className="eb-menu-item" onClick={openQrScan}>ربط جهاز آخر بالباركود</button>
            <button type="button" className="eb-menu-item is-danger" onClick={() => { void logout(); }}><IconLogout size={16} />تسجيل الخروج</button>
          </ActionMenu>
          <span className="student-topbar-wide">
            {onOpenGames && (
              <button type="button" className="student-topbar-link eb-student-games-entry" onClick={onOpenGames}>
                <IconSparkles size={16} />الألعاب التعليمية
              </button>
            )}
            {install.visible && (
              <button type="button" className="student-topbar-link eb-student-install-entry" disabled={install.busy} onClick={install.start}>
                <IconDownload size={16} />تثبيت التطبيق
              </button>
            )}
            <button type="button" className="student-topbar-link eb-student-qr-entry" onClick={openQrScan}>ربط جهاز آخر بالباركود</button>
            <button type="button" className="student-logout" onClick={() => { void logout(); }}><IconLogout size={16} />تسجيل الخروج</button>
          </span>
        </div>
        {install.dialog}
        {confirmDialog}
      </header>
      <section className="student-shell">{children}</section>
      {quickNav}
    </main>
  );
}
