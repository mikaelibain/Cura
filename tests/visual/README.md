# Cura visual checks

The approved UI is GitHub commit 4c4dc6097e7fa7e8fe927c615f3552b0eefcdd47, plus the canvas menu and sign-in button approved on December 30, 2026.
The screenshots exercise that build using a fictional board and four existing local product photos. No live retailer, private user data or API key is required.

Run from the repository root on Linux x64 with Node 22 or 24.

    npm ci
    npm run build
    npm ci --prefix tests/visual
    npm test --prefix tests/visual

Chromium is pinned in the separate visual-test lockfile. The checks render phone, tablet, laptop and wide desktop viewports. They compare full screenshots with pixelmatch, excluding antialiasing, and fail above 0.05% changed pixels per viewport. They also reject missing images, page errors, horizontal page overflow and a visible canvas scrollbar at startup.

Inspect actual images and failure diffs in scratch/visual. If a design change is approved, run the following locally after rebuilding, inspect each PNG and commit only intended changes.

    node tests/visual/check.mjs --update

A passing comparison covers the seeded editor state. It does not exercise real devices, live imports, or every interactive state.
