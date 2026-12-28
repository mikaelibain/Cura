# Pink Girl design-preview template

Added to the existing Cura picker, featured first and under Beauty. 735 × 920 board with #f5e1e5 fill; no reference-poster background. Six separate product items and eleven editable text elements. Children position-locked by default; parent board remains movable. Font: bundled Liberation Serif Italic, provisional substitute; see asset FONT-LICENSE.txt.

Images are AI-assisted reconstructions derived from the user-supplied design reference, not verified retailer product photographs or catalogue facts. Provenance is retained in item fieldSources. No prices, merchant links or purchase claims are invented. These are owner-private design-preview assets, not production catalogue approvals. Final product photography, rights/safety approval and exact font match remain outstanding.

The existing editor supplies item editing/replacement, context menus, board dragging, save/reload and proportional resizing. Text font sizes now scale with board resize alongside element boxes.

## Verification — 17 November 2026

Production build passed. Template, board lifecycle, gestures, sharing and board selection tests passed (60 tests), plus the new persistence/copy test. Full suite: 344/348 passed. Four failures also reproduced on untouched source commit 3c10836e42b19c54e11ead5c883199b4a0bab841: existing CSS radius token assertion, private-host URL validation, import reward quota and obsolete itemScale-range assertion. These existing issues remain open; this is a private design-preview update, not a production-readiness approval.

Browser QA: selected Pink Girl from the real picker; six images loaded; title text edited through inspector; lock toggled off and on; board drag moved its locked text by the same measured screen delta (50px,20px); proportional resize reduced title width and font size together (100px to 90.3009px); reloaded layered board retained text and image data.

## Interaction correction — 17 November 2026

Selected layered-board surfaces now remain beneath text and product layers. The authored title replaces the duplicate visible board header; the board surface stays draggable, keyboard operable and context-menu accessible. Name/price labels have a consistent centered width and scale with product instances; bottom number markers reserve their own label clearance. Each number is stored in its product item and therefore follows independent product movement and resizing. Existing saved numbered text layers migrate idempotently into product markers without resetting edits.

Text now uses a geometric world-space transform for layered board and individual-text resizing: font metrics and line boxes retain their authored proportions, including letter spacing and pill outlines. Fixed board padding/minimums no longer distort the authored artboard during resize. Resize cancellation restores the original text scale.

Verification: 67 targeted checks passed, including saved-data migration and marker attachment. Browser QA confirmed a selected, dragged board still shows every text layer and names/prices do not overlap adjacent products, markers or footer. On a shrink operation, text width ratio was 197.7121/271.3577 = 0.7286 and image width ratio was 92.0714/126.3751 = 0.7286.

## Seamless editing — 17 November 2026

Template text now edits directly on the board through an inline text field with a contextual font/size/colour/alignment toolbar. Enter or outside click finishes; Escape restores the original element and geometry. Position locking remains separate from content editing. Pill labels measure authored font metrics, grow with wording while retaining their centre, then wrap and grow vertically at board width. Typography and padding continue using board-space transforms.

Template product details now show Name and Price/Currency first, with replacement controls and More details collapsed. Product and text context menus have a short primary list. Board secondary actions live under More. Existing image transforms, numbered product attachments and resize logic are preserved.

Verification: build and 43 targeted checks passed, including pill growth, wrapping/width bounds and proportional sizing. Browser confirmed direct inline text editing, the small toolbar and automatic width growth. Browser transport disconnected during the final wrap/cancel and compact-panel interaction checks; those final interactions were not independently verified in this run.

## Compact surface polish — 17 November 2026

Formatting toolbar is 280px wide with 28px desktop controls, translucent/frosted surface, rounded borderless fields and a minimum 22px gap from the text; it switches below text near the top edge. Product details now use a viewport-responsive 260–320px panel with denser 32px inputs, Lock/Unlock first, and no unrelated Make a board footer. Product and board menus are 200px wide with compact rows. More uses an in-flow expansion with an explicit closed-state rule, replacing the oversized overlapping secondary popover. Coarse-pointer controls retain larger targets.

Build and 43 targeted checks pass. Browser transport continued to time out, so final visual/interaction verification of this polish remains unverified.
