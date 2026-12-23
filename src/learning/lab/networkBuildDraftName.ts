// B6 (docs/enterprise-student-book-drafts-b6.md) — which draft an «ابنِ الشبكة» exercise keeps on this device, decided at the source:
//   • a STUDENT's book (the Reader hands the student's opaque owner): the student's own draft of this exercise (deviceData.ts: the owner
//     and a digest of the exercise, never the id or the exercise in clear);
//   • no readable student, an exam's host (""), or anything that is not an opaque owner: none — nothing kept, nothing read;
//   • a TEACHER's book (no owner given): the device-wide draft, exactly as before (labConfig.ts, CE5).
// Imported only by the exercise's own lazy chunk: the Reader's first load carries no digest code.
import { networkBuildDraftKey } from "./labConfig";
import { networkBuildDraftKeyOf } from "../../student/deviceData";

export function networkBuildDraftName(blockId: string, owner: string | undefined): string | undefined {
  if (owner === undefined) return networkBuildDraftKey(blockId);
  return networkBuildDraftKeyOf(owner, blockId) || undefined;
}
