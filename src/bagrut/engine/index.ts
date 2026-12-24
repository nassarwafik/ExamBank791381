// BGR1 — «بجروتي+»: the calculation engine's public surface (docs/enterprise-bagrut-bgr-plan.md §5).
// One source for the web app and the API: this module and everything it reaches are compiled into
// api/src/lib/shared-finalization/bagrut/ (scripts/build-shared-finalization.mjs). Pure: it imports nothing but its own files.
export * from "./rules";
export * from "./grades";
export * from "./required";
export * from "./certificate";
export * from "./assumed";
export * from "./holds";
