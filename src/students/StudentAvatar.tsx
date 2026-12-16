import type { CSSProperties } from "react";
import ProfileAvatar from "../ui/ProfileAvatar";
import { useProfilePhoto } from "../ui/useProfilePhoto";
import type { ProfilePhotoMeta } from "./types";
import { avatarColorFor } from "./avatarColors";

/**
 * The roster row avatar: the student's photo when one exists (one authenticated request per photo VERSION, only for
 * students who have a photo), else their preset avatar, else the first letter of their name — drawn on the student's own
 * colour (ProfileAvatar's letter form paints var(--eb-primary); this wrapper sets it for its own subtree only). Decorative
 * here: the student's name is the next cell text, so the figure is hidden from assistive technology.
 */
export default function StudentAvatar({ token, studentId, name, avatarId, profilePhoto, size = 32 }: {
  token?: string; studentId: string; name: string; avatarId?: string; profilePhoto?: ProfilePhotoMeta | null; size?: number;
}) {
  const headers: Record<string, string> = token ? { "x-builder-token": token, Authorization: "Bearer " + token } : {};
  const photoUrl = useProfilePhoto(token ? "/api/student-profile-photo?studentId=" + encodeURIComponent(studentId) : null, headers, token ? profilePhoto?.version ?? null : null);
  const style = { "--eb-primary": avatarColorFor(studentId) } as CSSProperties;
  return <span className="eb-row-avatar" style={style} aria-hidden="true"><ProfileAvatar photoUrl={photoUrl} avatarId={avatarId} name={name} size={size} /></span>;
}
