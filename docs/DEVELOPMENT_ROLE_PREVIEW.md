# Creator / Visitor development preview

The private Cura Design Preview has a bottom-right Dev view switch. It is enabled only in Vite development or on the exact private design-preview hostname; it is not a production role or authentication mechanism.

Creator keeps the existing editable board and persistence. Visitor uses an allowlisted, independent presentation snapshot, hides editor/account/purchase controls and makes canvas content inert. Retailer links remain separately available. Customize remaps IDs into a temporary editable copy. Visitor/customized board state never reaches the creator localStorage save effect, and background enrichment does not run in those preview modes. Returning to Creator restores the captured original; repeated clicking Creator does not reset newer edits. Reset copy returns to the unchanged visitor snapshot. Reload returns to the saved creator board.

Build and 23 targeted tests passed, including public projection exclusion and independent-fork tests. Browser interaction verification was unavailable because the browser service remained disconnected in preceding work. This switch simulates the client experience and does not test or grant real backend permissions.

## Visitor-first activation

The preview now starts in Visitor with a sanitized snapshot and an untouched saved creator board retained in memory. Edit mode explicitly restores the creator board for editing; exiting Editing returns to Visitor. Customize keeps its independent temporary-copy behavior.

Visitor products accept native double-click and keyboard Enter to open a validated saved product URL in a new tab. Single-click does not select/edit. Missing links do nothing (with an explanatory item tooltip). The entire world is no longer inert: capture guards block editing/selection/context menus while allowing product activation. Text and board double-clicks remain read-only. The snapshot and temporary-copy autosave guards remain in effect.

Build and targeted activation, independent-copy and gesture tests passed. Browser verification remains unavailable due to the existing browser-service connection failure.
