# Cura v66 — stabilization release

**Date:** 2026-12-21  
**Baseline:** Existing published site, source commit `1bf98fc3a86429657cd712e56f2a1df1fa0e89c4` (Cura v64, hosted version 62). The requested v65 share architecture and proportional resize were not present in that deployed source. This release incorporates those missing capabilities. No new templates or product asset collection were introduced.

## Audit findings and changes

| Finding | Technical cause | Implemented correction |
|---|---|---|
| Board shrink clipped products instead of transforming them | Old manual-frame handler set a custom rectangle and crop flag; independent lock protection also rejected legitimate parent changes | Immutable gesture baseline and explicit parent transaction in `src/canvas/boardResize.ts`. Scale item rectangles and artwork, positions and decorative elements from original coordinates; preserve child lock states, respect locked parent/canvas, keep opposite anchor stable |
| Board/card handling felt unpredictable during pinch and drag | Multiple overlapping gesture refs and repeated model updates | Second touch hands off to camera pinch; discard pending parent-resize and item-drag previews, retain remaining finger for pan, suppress gesture-generated product activation. Reset interrupted gestures on blur, background and rotation |
| Wheel/pinch sometimes moved browser instead of canvas | Passively delegated wheel handler and per-event updates | One scoped non-passive native wheel listener, frame-coalesced pan and zoom, cached visible camera area, delayed persisted camera commit |
| Large interactive toolbar occupied mobile canvas | Every secondary command permanently visible; contradictory responsive overrides | Compact primary control strip; secondary actions in bounded scrollable More menu. Four compact workspace actions on small phones, single-line header in landscape where space allows; no commands removed |
| Responsive jump could use stale camera | Animated transition between differently sized viewports; separate DOM/camera update timing | Immediate camera write on reflow and destination jump; minor dynamic-height changes preserve camera zoom and world center; saved geometry remains immutable |
| Small selected object handles floated far beyond edges | Inverse-zoom offsets compounded at compact scale | Bring resize grips closer; retain hit areas. Enforce useful new minimums (board 120 × 96 world units, item 24 world units, grandfather smaller existing shapes) |
| Product tap opened editing menu on touch | Primary touch activation conflated selection and context | Tap selects; intentional long press/right click opens context menu; double tap still opens external product link |
| Share link only referenced owner browser's local storage | Existing local sharing implementation could not transport data to another device | Separate `ShareView`, server-side immutable, sanitized public snapshot with persistent R2 storage, revocation secret retained by owner locally, optional editable copy, independent privacy flags. Existing owner storage key retained |
| Share prices/names could be exposed through raw editor payload | No dedicated public data model | Allowlist serializer emits only opted-in totals, names, prices and bought state; no raw Board, private notes, owner storage or lock state. Separate read-only DOM |
| Full-canvas fit made shared multi-board collections very small on phones | Wide world fit constrained by small viewport | Start on first board on narrow screens; board jump changes camera only, Fit returns overview, normal pan/zoom retained |

## Validation evidence

- Production TypeScript and Vite/Worker build passed successfully. Bundler warned that the main JS chunk exceeds 500 kB minified; it is approximately 517 kB (about 148 kB gzipped). No claim of a fully optimized bundle.
- Full source/logic test suite: **439 passed, 0 failed**. Five new focused v66 tests include all eight parent resize edges/corners, anchors, locked members, containment, minimums, unchanged unrelated products, chrome-height camera behavior, allowlist and public storage authorization. Two earlier source assertions were updated to reflect the deliberately replaced crop and mobile primary-tap behavior; the existing exchange-rate Worker test now includes the injected share service.
- Real cloud Chromium browser: **55 passed, 0 failed** in final `qa/v66.html` acceptance run using an isolated fixture. This is actual browser execution, iframe viewport simulation, not physical-device verification.
- Earlier v64 regression harness: 27 passed, two failed (stale distant-board camera after 390 px reflow). Both failure paths corrected and checked in the final v66 matrix. Right-click unlock, touch-hold bottom sheet, locked product unlock, movement cancels long press and hidden canvas lock icons passed in the earlier harness.
- Observed actual mouse drag on selected board east edge: frame width and both product positions/widths visibly scaled; bought/locked state unchanged. Keyboard parent resize confirmed board width 620 → 612 and locked child transformed.
- Owner share dialog fit a simulated 390 × 844 viewport. Local developer endpoint produced a share snapshot. An initial proxy-origin failure was corrected, then retested successfully. Verified hidden totals, names, prices, bought status and notes are absent from actual response and label/badge DOM; separate introduction existed before entry; viewer had no edit controls. Actual viewer zoom button changed 94% → 112%. Final narrow viewer starts on first board, with a board jump control and Fit.
- Visually inspected 390 × 844, 320 px, landscape, tablet, desktop/ultra-wide portions and share intro/view. The outer QA harness iframe can be wider than the browser window; viewport geometry assertions run inside it. Screenshots of every exact viewport were not individually captured or reviewed.

### Responsive matrix

All rows passed shell bounds/no page horizontal overflow, geometry persistence and bounded More menu. Compact widths additionally passed distant-board navigation.

| CSS viewport | Result |
|---|---|
| 320 × 568 | Pass |
| 375 × 667 | Pass |
| 390 × 844 (iPhone 12 dimensions) | Pass |
| 430 × 932 | Pass |
| 844 × 390 (landscape) | Pass |
| 768 × 1024 | Pass |
| 820 × 1180 | Pass |
| 1024 × 768 | Pass |
| 1280 × 720 | Pass |
| 1440 × 900 | Pass |
| 1920 × 1080 | Pass |
| 2560 × 1080 | Pass |
| 500 × 800 narrow desktop | Pass |

## Security and persistence model

Owner editing remains browser-local (same existing storage key), not a cloud-synced account. A share is an intentionally published snapshot, not a live mutable board. New links reveal only selected metadata, but product images, external URLs, board titles and user-authored artwork/text remain visible. Information printed in product images or embedded in URL slugs may still be inferred. Copy is off by default; if enabled it imports an independent editable copy from the already-public data into the recipient's canvas, without overwriting existing content. Revocation requires the randomly generated secret kept in the creating browser; clearing that browser's storage may lose the revocation key. Legacy links were local-only and cannot be recovered across devices; same-browser legacy previews use conservative defaults. No cross-device owner authentication or rate-limiting service has been implemented.

## Outstanding and verification limits

- No physical iPhone 12, physical tablet, iOS keyboard/address-bar, real mobile Safari or iOS WebView was available. WebKit was not available. Physical pinch, Safari background restore, virtual keyboard, text-scale changes and trackpad hardware behavior need device testing.
- The repository's Playwright Chromium harness was created but could not run in the executor because the Chromium binary was missing (wrapper executable existed, target did not). Browser QA instead used the available real cloud Chromium with fixture and direct pointer interactions. Frame cadence/FPS, heap sampling, 60 fps target and dense hundreds-of-items benchmark were not measured; no performance guarantee.
- The complete 17-step end-to-end production workflow with real retailer imports, repeated undo/redo, every editor drawer and actual product-link popup was not exhaustively verified. Existing unit/logic regression tests passed and the isolated browser checks tested the indicated subset. External resolver/price availability remains subject to retailer access and upstream services.
- The existing styling and template assets are preserved in source; existing compositions intentionally containing overlaps are not automatically rearranged. This is a targeted stabilization, not a wholesale rewrite of all accumulated CSS or full componentization. Small fixed-size cards truncate long labels, and zoom is still necessary to inspect very small compositions.
- The deployable Worker uses actual R2 storage (the test harness used an ephemeral local adapter); verify hosted sharing separately after deployment. Legacy same-browser links do not become durable automatically.

## Reproduction

From source: `npm ci`, `npm test`, `npm run build`. For development, `npm run dev`; open `/qa/v66.html` and run acceptance checks. This fixture simulates several sizes, uses synthetic products and isolated browser storage, and temporarily stores its own sanitized share in the developer R2-compatible adapter. The separate `scripts/qa/v66-browser.mjs` runner is designed for an installed Chromium and production Worker output. Neither harness accesses the owner's existing boards.
