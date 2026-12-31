<!-- markdownlint-disable -->

<p align="center">
  <a href="https://github.com/alsyundawy/pear-desktop-mac">
    <img src="assets/icon.png" width="96" height="96" alt="Pear Desktop Application Logo">
  </a>
</p>

# Release DocNote: 3.11.10

**Repository**: [alsyundawy/pear-desktop-mac](https://github.com/alsyundawy/pear-desktop-mac)<br>
**Release Version**: `3.11.10` (`v3.11.10`)<br>
**Base Version**: `3.11.9` (`b15ac466`, including Dependabot PRs #18–#21)<br>
**Date**: 01 January 2027<br>
**Status**: VM-Verified — Typecheck 0 Errors, Test Typecheck 0 Errors, Oxlint 0 Warnings/0 Errors (290 files), ESLint `--max-warnings=0` (0 Errors, 0 Warnings), Vite Build Passed (3,691 modules), Playwright Unit + 18-Viewport Chromium Responsive Tests 100/100 Passed, `pnpm audit --audit-level=low`: 0 Vulnerabilities. Published macOS DMGs (`arm64` 121.50 MiB, `x64` 127.14 MiB) verified on GitHub Releases `v3.11.10`.

---

## 1. Executive Summary

Release **3.11.10** (`v3.11.10`) is a comprehensive security remediation, API/MCP live-wiring, plugin reliability, responsive/accessibility polish, and dependency/CI modernization release for Pear Desktop Mac.

### Corrections to Prior `v3.11.9` DocNote Inaccuracies

During the full-repository audit, three factual gaps in the prior `v3.11.9` release documentation were identified and resolved:

1. **`/mcp` was previously unauthenticated**: The prior DocNote stated `/mcp` was token-guarded; in code, `/mcp` was registered without `jwtGuard`/`clientAuthGuard`. Fixed in `src/plugins/api-server/backend/main.ts`.
2. **25+ MCP operations were stubs/no-ops/hardcoded**: `createDefaultOperations` in `src/plugins/api-server/backend/mcp-tools.ts` contained placeholder or hardcoded implementations. Replaced with live wired handlers and honest `404`/`501` outcomes where no backend exists.
3. **Production renderer CSS was never injected**: `dist/renderer/youtube-music.css` (22.68 kB, including `mdui/mdui.css`) was emitted by Vite but not injected by `src/index.ts`. Fixed via `loadProductionRenderer()` + `initTheme()`.

---

## 2. Security Audit & Remediation (CVE / CWE / OWASP)

### 2.1 Code-Level Security Findings Fixed

| Area / File | CWE / Risk Class | Remediation |
| :--- | :--- | :--- |
| `src/plugins/api-server/backend/main.ts` | Missing Auth / Bypass | Enforced `mcpGate` → `jwtGuard` → `clientAuthGuard` on `/mcp`; replaced `endsWith('/api/v1/ws')` with exact `path === '/api/v1/ws'`; backfilled empty secret on startup. |
| `src/plugins/api-server/config.ts` | Weak Secret (CWE-338) | Replaced `Date.now().toString(36)` secret generation with Web Crypto `getRandomValues` (32 random bytes). |
| `src/plugins/api-server/backend/routes/auth.ts` | Auth Fail-Open / Races | Added fail-closed `503` (empty secret) and `403` (unknown strategy), `CLIENT_ID_SCHEMA` control-char validation (max 128), single-flight `pendingApprovals` map, `HS256` pinning, and fresh config re-read before save. |
| `src/plugins/api-server/backend/mcp-tools.ts` | Prototype Pollution / Info Leak | Redacted API secrets in `getConfig`; recursively blocked `__proto__`, `constructor`, `prototype`, and `plugins.api-server.{secret,authorizedClients,authStrategy}` mutations in `patchConfig`/`patchFeatureFlags`; enforced `/^[A-Za-z0-9_-]{11}$/` video ID validation. |
| `src/plugins/synced-lyrics/backend.ts` | SSRF (CWE-918) | Enforced strict HTTPS allowlist of 7 active lyrics provider hostnames (removed dead `genius.com` & `www.megalobiz.com`), allowed methods (`GET`/`POST`/`HEAD`), 12 s timeout, and 5 MB response cap. |
| `src/plugins/in-app-menu/main.ts` | Arbitrary File Read (CWE-22) | Deleted dead `image-path-to-data-url` IPC handler; validated integer `commandId` and enabled state. |
| `src/plugins/notifications/interactive.ts` | XML Injection (CWE-91) | XML-escaped all toast text/attribute fields; converted icon paths via `pathToFileURL`. |
| `src/plugins/auth-proxy-adapter/backend/index.ts` | Buffer Bounds / Secret Log | Added SOCKS5 IPv4/domain/IPv6 bounds checks, reply `0x08` on invalid `atyp`, `socks4:`/`socks5:` + explicit port validation, credential redaction in logs, and removed self-proxy fallback. |
| `src/index.ts`, `src/providers/protocol-handler.ts`, `src/providers/song-info.ts` | Open Redirect / CSP / IPC | Added `isAllowedNavigationUrl` (`will-navigate`, `setWindowOpenHandler`), scoped CSP removal/ACAO strictly to YouTube/Google HTTPS hosts, explicit `switch` protocol command allowlist, `SAFE_PLUGIN_ID_RE` + `isPlainObject` guards, and HTTPS thumbnail/start URL allowlists. |
| `src/plugins/downloader/main/index.ts` | JS Injection (CWE-94) | JSON-escaped `env.n`/`env.sig` and eliminated DOM selector injection in `isPremium`. |
| `src/plugins/scrobbler/menu.ts`, `index.ts`, `services/lastfm.ts` | Secret Exposure / Auth | Switched key/secret/token prompts to `type: 'password'`, removed plaintext defaults from JSDoc comments, validated Last.fm HTTPS URLs, and bounded session retry loops. |
| `assets/error.html` | Inline Script Handler | Replaced inline `onclick` with DOM event listener inside `<script>`. |

### 2.2 Dependency Security Overrides (`pnpm-workspace.yaml`)

Initial VM audit (`pnpm audit --audit-level=low`) reported **19 vulnerabilities** (2 low, 12 moderate, 5 high, 0 critical). All 19 were remediated to **0 vulnerabilities**:

| Package | Vulnerable Advisory Range(s) | Override / Resolved Version |
| :--- | :--- | :--- |
| `minimatch` | `>=7.4.0 <=11.0.24` (6 advisories: 1 high, 4 mod, 1 low) | `3.1.5`, `5.1.9`, `^11.0.33` |
| `glob` | `>=9.2.0 <=15.0.4` (2 advisories: 1 mod, 1 low) | `^15.0.20` |
| `js-yaml` | `>=4.0.0 <4.3.3` (1 high) | `4.3.3` |
| `semver` | `<5.7.3`, `>=6.0.0 <6.3.2`, `>=7.0.0 <7.8.6` (3 mod) | `5.7.3`, `6.3.2`, `7.8.6` |
| `parse5` | `>=7.0.0 <8.1.1` (1 high) | `8.1.1` |
| `domutils` | `>=1.0.0 <=4.0.2` (6 advisories: 2 high, 4 mod) | `4.1.2` |

**Final Audit Outcome (`task-613`)**: `pnpm audit --audit-level=low` → **`No known vulnerabilities found`**.

---

## 3. Dependency & GitHub Actions Upgrades

- **Key Runtime & Tooling Upgrades (`package.json`)**: `electron` `42.11.16` → `43.10.1` (last line supporting macOS 12 Monterey; 44+ require macOS 13), `@ghostery/adblocker-electron*` `2.20.7`, `@hono/*` + `hono@4.13.28`, `@jellybrick/dbus-next@0.11.4`, `@jellybrick/mpris-service@2.2.4` (with local constant compatibility fix), `@modelcontextprotocol/sdk@1.32.3`, `@xhayper/discord-rpc@1.5.1`, `i18next@26.7.2`, `node-html-parser@9.1.0`, `solid-js@1.9.21`, `youtubei.js@18.3.0`, `zod@4.6.7`, `electron-builder*@26.18.0`, `@playwright/test@1.66.1`, `typescript-eslint@8.79.0`, `vite-plugin-solid@2.11.17`, `glob@15.0.20`, `node-gyp@13.2.0`, and `oxlint@1.100.0`.
- **GitHub Actions Updates & De-Duplication (`.github/workflows/`)**:
  - **NEW `ci.yml`**: Fast `ubuntu-latest` gate running `pnpm typecheck`, test `tsc`, `oxlint src`, `eslint ./src --max-warnings=0`, `pnpm build` + bundle check, Playwright unit + 18-viewport Chromium responsive audit, `pnpm audit --audit-level=low` (plus weekly cron), and SHA-pinned `zizmorcore/zizmor-action@1e39f8d373aa54ec2f761ee0c382a90848d21b38` (`v0.10.0`).
  - `MegaLinter.yml`: `actions/checkout@v6` → `@v7`
  - `dependency-review.yml`: `actions/dependency-review-action@v4` → `@v5`, switched to `ubuntu-latest`
  - `issue-triage.yml`: `anthropics/claude-code-action@v1.0.99` → `@v1.0.298`, switched to `ubuntu-latest`
  - `reviewdog.yml`: `reviewdog/action-setup` `v1.3.0` → `v1.5.0` (`d8a7baabd7f3e8544ee4dbde3ee41d0011c3a93f`), switched to `ubuntu-latest`
  - `codeql.yml`: switched `build-mode: none` jobs to `ubuntu-latest` (frees macOS runners)
  - `super-linter.yml`: de-duplicated against MegaLinter to run only unique `CSS`, `HTML`, `BASH`, and `NIX` checks
  - `build-macos.yml`: removed duplicate `tags` trigger (handled exclusively by `release-macos.yml`), added `concurrency:`, default `ref` → `v3.11.10`
  - `release-macos.yml`: default `tag` → `v3.11.10` (`pnpm/action-setup@v6` retained for `macos-15-intel` compatibility with pnpm 11)

---

## 4. 30 Engineering Review Pillars — 7 Tiers (38 Dimensions)

| Tier | Pillar | Status | Empirical Notes |
| :--- | :--- | :--- | :--- |
| **1. Correctness** | 1. Bug Review | ✅ Pass | Fixed `/mcp` auth, `kuromoji` patch, `mpris` exports, `synced-lyrics` `setNetFetch`, Last.fm timestamps, `compact-sidebar`, `captions-selector`, `lumiastream`, `video-toggle`, `cpu-tamer`. |
| | 2. Syntax Review | ✅ Pass | `tsc --noEmit` 0 errors (src & test); all 11 YAML and `package.json` parse cleanly on VM. |
| | 3. Runtime Review | ✅ Pass | Removed preload `while (blocked);` deadlock; fixed `AudioContext` duplication; guarded destroyed windows. |
| | 4. Logic Review | ✅ Pass | Fixed `setRepeat` delta mod 3, negative `seekBy`, `retry()` local counter, `setMute`, `MusixMatch` 401 retry limit, `sponsorblock` non-mutating sort. |
| **2. Resource & Concurrency** | 5. Memory Review | ✅ Pass | Bounded `synced-lyrics` proxy (5 MB) & image fetches (10 MB); `happyDOM.close()`; `content-visibility: auto` on playlist rows. |
| | 6. Resource Leak Review | ✅ Pass | Cleaned listeners, intervals, observers, `adoptedStyleSheets`, `MediaStream` tracks, WebGL contexts, and `wss` across plugins & `TitleBar.tsx`. |
| | 7. Concurrency Review | ✅ Pass | Mutex-serialized `requestIpcResponse`, single-flight auth `pendingApprovals`, `updateSequence` race guard in `album-color-theme`. |
| | 8. Thread Safety Review | ✅ Pass | Serialized IPC channels with `async-mutex`; bounded timeouts on all async waits/fetches. |
| **3. Code Hygiene** | 9. Dead Code Review | ✅ Pass | Deleted `music-together/queue/{client,sha1hash}.ts`, `image-path-to-data-url`, `peard:get-path`, unused `cleanUp`/`refreshMenu`/`Preset`. |
| | 10. Duplicate Code Review | ✅ Pass | Extracted `loadProductionRenderer()` in `src/index.ts`; unified `getAudioGraph(video)`. |
| | 11. Circular Dependency Review | ✅ Pass | Clean Vite production builds for main/preload/renderer with zero bundle errors. |
| **4. Security & Trust** | 12. Security CVE/CWE/CVSS Review | ✅ Pass | 0 `pnpm audit --audit-level=low` advisories; see Section 2 for CWE remediations & Section 5 for residual notes. |
| | 13. Input Validation Review | ✅ Pass | Zod bounds on `api-server` schemes, `CLIENT_ID_SCHEMA`, `VIDEO_ID_RE`, `SAFE_PLUGIN_ID_RE`, URL allowlists. |
| | 14. Error & Exception Handling | ✅ Pass | `try/finally` in `mcp.ts` & `downloader`, `try/catch` in `cache-maintenance.ts`/`decodeURIComponent`/`websocket`, `.catch()` guards. |
| | 15. Performance Bottleneck Review | ✅ Pass | `skip-silences` 2 ms → 50 ms loop; targeted `mdui` imports; compositor lyrics glow; unused assets excluded from installer. |
| **5. Architecture & Structure** | 16. Architecture Review | ✅ Pass | Main/preload/renderer separation preserved; `ipc-request.ts` isolates request-reply IPC. |
| | 17. Module Review | ✅ Pass | 50 plugin directories + `audio-compressor.ts` + `utils/` helper module audited. |
| | 18. Interface Review | ✅ Pass | Explicit `defaultConfig` typings for `createPlugin`; honest `404`/`501` MCP outcomes. |
| | 19. Integration Review | ✅ Pass | `synced-lyrics` `setNetFetch` bridge restored; `loadProductionRenderer()` connects Vite CSS output to `initTheme()`. |
| | 20. Dependency Review | ✅ Pass | All compatible deps upgraded; breaking majors held intentionally; Electron 43.10.1 pinned for macOS 12. |
| **6. Compatibility** | 21. API Compatibility Review | ✅ Pass | Handled `@jellybrick/mpris-service@2.2.4` export removal; preserved REST/WS/MCP schemas. |
| | 22. Backward Compatibility Review | ✅ Pass | Electron 43.10.1 keeps macOS 12 Monterey; historical `addedVersion: '3.11.9'` preserved on v3.11.9 plugins. |
| | 23. Scalability Review | ✅ Pass | Stateless `/mcp` transport closed per request; responsive CSS from 320px to 4K + `safe-area-inset-*`. |
| **7. Quality & Assurance** | 24. Linter Review | ✅ Pass | `oxlint src`: 0 warnings/0 errors (290 files). `eslint ./src --max-warnings=0`: **0 errors, 0 warnings**. All 12 YAML & `package.json` parse cleanly. |
| | 25. Coding Standard Review | ✅ Pass | ESLint `--fix` + Prettier formatting applied; `git diff --check` passed. |
| | 26. Maintainability Review | ✅ Pass | Clear helper decomposition (`loadProductionRenderer`, `requestIpcResponse`, `defaultConfig`, named math intermediates). |
| | 27. Readability Review | ✅ Pass | Removed obsolete comments/debug scrollbar styles; consistent bilingual READMEs. |
| | 28. Unit Test Review | ✅ Pass | Added `createDefaultOperations` live wiring test & `tests/responsive-viewports.test.ts` (18 real viewports 320px–4K). |
| | 29. Integration & Regression Review | ✅ Pass | Full Vite main/preload/renderer production build passed; 100/100 unit & Chromium responsive tests passed. |
| | 30. Test Coverage Review | ⚠️ Partial | Unit + headless Chromium responsive suite covers core MCP/lyrics/filter/adblock/CSS/HTML (`100` tests); full live authenticated Electron GUI E2E against `music.youtube.com` was not executed on headless VM. |

---

## 5. Known Residual / Deferred Items (Transparency)

- **`src/plugins/downloader/main/index.ts`**: Still uses `new Function` where required by `youtubei.js` deciphering and `bgutils-js` PoToken generation (`env.n`/`env.sig` are now JSON-escaped and `happyDOM` is closed in `finally`).
- **`src/plugins/scrobbler/index.ts`**: Retains upstream public Last.fm desktop client runtime defaults (plaintext copies removed from JSDoc comments) so existing scrobbling continues working.
- **`src/plugins/skip-ai-slop/{KeywordList,SearchBlocked}.tsx`**: Uses `--sui-*` classes inherited from upstream settings UI host (equalizer now has complete `--sui-*` fallbacks in `equalizer/style.css`).
- **Live Electron GUI E2E**: Full authenticated `music.youtube.com` playback E2E tests are excluded from headless Linux CI (only unit + Chromium viewport tests run there).
- **Published Release Tag**: Release assets on tag `v3.11.10` were built from commit `e417463c` (`arm64` `121.50 MiB`, `x64` `127.14 MiB`).

---

## 6. Empirical VM Verification Matrix (`task-878` & `task-883`)

| Check | Command (VM: `alsyundawy-lg`, Node 24, pnpm 11.29.2, Chromium 161.0.8219.4) | Result |
| :--- | :--- | :--- |
| **TypeCheck (Src)** | `pnpm typecheck` (`tsc -p tsconfig.json --noEmit`) | ✅ **0 Errors** |
| **TypeCheck (Test)** | `pnpm exec tsc -p tsconfig.test.json --noEmit` | ✅ **0 Errors** |
| **Oxlint** | `pnpm exec oxlint src` | ✅ **0 Warnings, 0 Errors (290 files, 96 rules, 29 ms)** |
| **ESLint (Strict)** | `pnpm exec eslint ./src --max-warnings=0` | ✅ **0 Warnings, 0 Errors** |
| **Production Build** | `pnpm build` (`electron-vite build`) | ✅ **Main: 2,637 modules (5.12 s, 549 KB) / Preload: 381 modules (1.03 s, 451 KB) / Renderer: 673 modules (5.84 s; `youtube-music.css` 22.68 kB, `youtube-music.iife.js` 6,476.49 kB)** |
| **Unit + Responsive** | `PLAYWRIGHT_HEADLESS=1 PWTEST_WORKERS=1 pnpm exec playwright test --project=unit` | ✅ **100/100 Passed (10.2 s, incl. 18 viewports 320px–4K)** |
| **Security Audit** | `pnpm audit --audit-level=low` | ✅ **No known vulnerabilities found** |
| **YAML / JSON Parse** | `python3` (`yaml.safe_load` / `json.loads`) | ✅ **12/12 YAML & `package.json` valid** |
| **Whitespace Check** | `git diff --check` | ✅ **OK** |

---

## 7. Changed Files Summary

Release `3.11.10` (`e417463c` + follow-up deep audit & CI de-duplication pass):

- **Added**: `src/plugins/api-server/backend/ipc-request.ts`, `README.id.md`, `.github/workflows/ci.yml`, `tests/responsive-viewports.test.ts`.
- **Deleted**: `src/plugins/music-together/queue/client.ts`, `src/plugins/music-together/queue/sha1hash.ts`, `src/plugins/synced-lyrics/providers/LyricsGenius.ts`, `src/plugins/synced-lyrics/providers/Megalobiz.ts`.
- **Workflows & Build Config**: `.github/workflows/{MegaLinter,build-macos,ci,codeql,dependency-review,issue-triage,release-macos,reviewdog,super-linter}.yml`, `.gitignore`, `.mega-linter.yml`, `electron-builder.yml`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `patches/kuromoji@0.1.2.patch`.
- **Core Runtime & Providers**: `assets/error.html`, `src/config/{index,plugins,store}.ts`, `src/index.ts`, `src/loader/renderer.ts`, `src/menu.ts`, `src/music-player.css`, `src/preload.ts`, `src/providers/{app-controls,cache-maintenance,decorators,protocol-handler,song-controls,song-info-front,song-info}.ts`, `src/renderer.ts`, `src/tray.ts`, `src/types/settings.ts`, `src/utils/wait-for-element.ts`.
- **API Server & MCP**: `src/plugins/api-server/{config,menu}.ts`, `backend/{main,mcp,mcp-tools,types}.ts`, `backend/routes/{auth,control,websocket}.ts`, `backend/scheme/{go-back,go-forward,queue,seek,set-volume,switch-repeat}.ts`, `tests/api-server-mcp-tools.test.ts`.
- **Plugins & Styles**: `album-actions`, `album-color-theme`, `ambient-mode`, `amuse`, `audio-compressor.ts`, `auth-proxy-adapter`, `blur-nav-bar`, `captions-selector`, `clock`, `compact-sidebar`, `crossfade`, `custom-output-device`, `disable-autoplay`, `discord`, `do-not-track`, `downloader`, `equalizer`, `in-app-menu` (incl. `Panel.tsx` & `TitleBar.tsx`), `lumiastream`, `music-together`, `navigation`, `notifications`, `performance-improvement/scripts/{cpu-tamer,rm3/rm3.js}`, `picture-in-picture`, `playback-speed`, `precise-volume`, `prefer-song`, `quality-changer`, `scrobbler`, `sfw-music/README.md`, `shortcuts` (incl. `mpris.ts` & `mpris-service.d.ts`), `skip-ai-slop`, `skip-disliked-songs`, `skip-silences`, `sponsorblock`, `synced-lyrics`, `transparent-player`, `utils/renderer/html.ts`, `video-toggle`, `visualizer`.
