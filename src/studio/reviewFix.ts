import { createContext } from "react";

// ES1 — the round trip «إصلاح» → back to the review. The review step says a fix has started (and, for the cover, which part of the setup
// step to open at); the workspace then turns its next-step button into «العودة إلى المراجعة» until the teacher is back. UI state only.

export type ReviewFixFocus = "cover" | null;
export type ReviewFixValue = { begin: (focus?: ReviewFixFocus) => void; focus: ReviewFixFocus; focused: () => void };
export const ReviewFixContext = createContext<ReviewFixValue>({ begin: () => {}, focus: null, focused: () => {} });
