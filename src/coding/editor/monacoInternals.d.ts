// L4 — the few Monaco internals the C# studio's engine (monacoStudioEngine.ts) uses to give its editors the suggest list's one
// service; monaco-editor ships no declarations for these module paths. Only what is used, typed loosely.
declare module "monaco-editor/editor/contrib/suggest/browser/suggestMemory.js" {
  export const ISuggestMemoryService: unknown;
  export const SuggestMemoryService: unknown;
}
declare module "monaco-editor/editor/standalone/browser/standaloneServices.js" {
  type Instantiation = { createChild(services: unknown): Instantiation; createInstance(ctor: unknown, ...args: unknown[]): unknown };
  export const StandaloneServices: { initialize(overrides: Record<string, unknown>): Instantiation };
}
declare module "monaco-editor/editor/standalone/browser/standaloneCodeEditor.js" {
  export const StandaloneEditor: unknown;
}
declare module "monaco-editor/platform/instantiation/common/serviceCollection.js" {
  export class ServiceCollection { constructor(...entries: [unknown, unknown][]); }
}
declare module "monaco-editor/platform/instantiation/common/descriptors.js" {
  export class SyncDescriptor { constructor(ctor: unknown); }
}
declare module "monaco-editor/platform/registry/common/platform.js" {
  export const Registry: { as(id: string): unknown };
}
