/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import { contentSecurityPolicyPlugin } from './scripts/content-security-policy.ts'
import { offlineLabPackPlugin } from './scripts/build-offline-lab-pack.mjs'

// https://vite.dev/config/
export default defineConfig({
  // D2 — the built index.html carries the application's Content-Security-Policy (scripts/content-security-policy.ts).
  // Visual lab V14 — after the build, the offline lab's pack list (dist/offline-lab.json; scripts/build-offline-lab-pack.mjs).
  plugins: [react(), contentSecurityPolicyPlugin(), offlineLabPackPlugin()],
  // Phase L.6a — in the deployed app a learning module body comes ONLY from the API (src/learning/content/moduleBodySource.ts →
  // moduleBodySource.server.ts). Under Vitest that one module resolves to the authored-content loader instead, so suites that read
  // the real book need no server; the API transport is tested on its own. Never applies to `vite build`.
  resolve: process.env.VITEST
    ? { alias: [{ find: /^.*\/content\/moduleBodySource$/, replacement: fileURLToPath(new URL('./src/learning/content/moduleBodySource.bundled.ts', import.meta.url)) }] }
    : undefined,
  // QA2 4c — agent sessions keep scratch git worktrees under .claude/worktrees (full copies of the repository); the root suite must
  // never collect their tests as a second, stale copy of this one. Everything else keeps Vitest's defaults.
  test: {
    exclude: [...configDefaults.exclude, '**/.claude/worktrees/**'],
    // Tadris+ P8-B2b — each test starts on a clean device (the remembered table / view preferences are cleared before every test).
    setupFiles: ['./src/test-setup/devicePrefsReset.ts', './src/test-setup/studentViewReset.ts'],
    // DR1 Review Fix 1 — the dynamic half of the storage inventory guard: every blob name the API code writes through the in-memory
    // storage double during the run must be classified by scripts/lib/restore-verify/inventory.mjs, or the run fails at its end.
    globalSetup: ['./scripts/test-setup/storage-names-guard.mjs'],
    // happy-dom 21 stopped loading iframe documents by default ("Iframe page loading is disabled"); the print reports / login cards
    // (a same-origin about:blank iframe) and the SmartSim bridge tests (an iframe's contentWindow) rely on the version 20 behaviour.
    environmentOptions: { happyDOM: { settings: { enableIframePageLoading: true } } },
  },
  build: {
    // Visual lab V14 (docs/enterprise-csharp-visual-lab-plan.md §24) — a second page, the offline C# lab (lab.html). The manifest lets
    // the pack plugin (scripts/build-offline-lab-pack.mjs) list exactly the files that page needs (it removes dist/.vite afterwards).
    manifest: true,
    rollupOptions: {
      input: { index: fileURLToPath(new URL('./index.html', import.meta.url)), lab: fileURLToPath(new URL('./lab.html', import.meta.url)) },
      // Content hashes in emitted file names use base-36 (0-9a-z, 8 characters ≈ 41 bits) instead of base-64. The initial bundle's
      // lazy-import tables carry ~250 hashed names; base-64 ones are near-random bytes that gzip cannot shrink and that re-roll whenever
      // a lazy chunk changes, which moved the measured initial graph by ±15 bytes around a budget it met by 8. Code is unchanged.
      output: {
        hashCharacters: 'base36',
        // BG-V84 — two chunks of the static student shell keep their own name, because the in-place chunk recovery refuses to
        // remap them by NAME (NEVER_REMAP in src/recoverableLazy.ts; the bundle guard checks each name is a chunk of the build).
        // Up to Vite 8.3 (Rolldown 1.2) the automatic splitting emitted them as `rolldown-runtime` and `react`. Rolldown 1.3
        // (Vite 8.4) adds a chunk optimization on by default (`experimental.chunkOptimization.avoidRedundantChunkLoads`) that
        // moved React and the module runtime into `registerServiceWorker`, a chunk the deny-list does not name. These groups
        // name exactly the modules those two chunks held on Vite 8.3, and nothing else: on Vite 8.3 the build is byte-for-byte
        // unchanged, on Vite 8.4 every chunk keeps its Vite 8.3 name and content. (Measured on Rolldown 1.3.4: that optimization
        // is skipped once any group is declared, so either group alone already restores both chunks; turning the optimization
        // off instead reshapes other chunks of the student shell.) The bundle guard stays the end-to-end check; the config's
        // shape is pinned by scripts/vite-chunk-groups.bgv84.test.ts. Never add a group whose name is not on NEVER_REMAP.
        codeSplitting: {
          groups: [
            { name: 'rolldown-runtime', test: /^\0rolldown[\\/]runtime\.js$/, priority: 2 },
            { name: 'react', test: /[\\/]node_modules[\\/]react[\\/](index\.js|cjs[\\/]react\.production\.js)$/, priority: 1 },
          ],
        },
      },
    },
  },
})
