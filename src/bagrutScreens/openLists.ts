import { createContext } from "react";

/** BGR56 — the long lists the reader opened with «عرض الكل», by name: the page keeps them while a student's card is open. */
export const OpenLists = createContext<Set<string>>(new Set());
