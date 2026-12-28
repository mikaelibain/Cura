# Cura v58 — desktop device feedback corrections

## Changes
- Desktop mouse/trackpad primary click selects or deselects; secondary click opens the context menu. Blank desktop click no longer opens quick import. Touch tap/hold remains contextual; marquee selection no longer opens a floating menu.
- Add price is a direct action that dismisses all contextual surfaces, opens Details, focuses and scrolls the price field into view. Board selection/group creation does not automatically open the inspector.
- Ordinary grouped frames fit destination card sizes and measured metadata, preserve locked positions, and remain finite. Unlocked edge cards may be moved minimally to fit inside the page and reserve the header. New groups expand when measured contents exceed the frame, only if still inside the page.
- The deployed Worker now implements the exchange-rate endpoint. Valid USD-base rates are saved per product as a dated snapshot; native listing price/currency remain unchanged. Estimates are explicitly marked. Existing cards without a snapshot are backfilled once from available rates. No fake 1:1 conversion. When a rate is missing, original currency amounts remain visible separately.
- Conversion is enabled by default (including one-time settings migration). The user can still choose native listing-price display. Ordinary board headers display current cost without requiring a budget, plus separate budget and actual spent if available. Missing product prices are identified. The canvas's existing canonical URL de-duplication is preserved. Budget threshold is evaluated in the budget's own currency against each item's saved rate.

## QA
- Production TypeScript/Vite/Worker build successful.
- 394/394 automated tests, including native Worker success/cached/failure responses, stored FX snapshots, unknown currency native subtotals, partial prices, desktop/touch activation policy, direct Add price, and finite group frame geometry.
- Updated existing QA harness to exercise primary selection and right-click contextual actions on desktop. Live physical-device/browser replay remains outstanding.
- Product price extraction is not guaranteed for all retailers; missing prices remain manually editable, not invented. Template compositions and public launch are outside this fix.
