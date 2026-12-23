import type { BuildPreviewRow } from "./bagrutApi";
import { rowName } from "./buildText";

/** The rows of a preview that are not new students: who has an account already, and who is not added and why. */
export default function BagrutPreviewRefusals({ existing, refused }: { existing: BuildPreviewRow[]; refused: BuildPreviewRow[] }) {
  return <>
    {existing.length > 0 && <ul aria-label="لهم حساب سابق">{existing.map((r, i) => <li key={i}><bdi>{rowName(r)}</bdi> · <span dir="ltr">{r.identityNumber}</span>: {r.message}</li>)}</ul>}
    {refused.length > 0 && <ul aria-label="لا يُضافون">{refused.map((r, i) => <li key={i}><bdi>{rowName(r)}</bdi> · <span dir="ltr">{r.identityNumber}</span>: {r.error}</li>)}</ul>}
  </>;
}
