# Cura on Windows

Extract the entire ZIP into a new folder. Open PowerShell in the folder that contains package.json. Use Node 22.23.1 or a newer supported version.

1. Install the project dependencies with `npm.cmd ci`.
2. Install the test browser with `npx.cmd playwright install chromium`.
3. Run the full browser audit with `npm.cmd run test:ux`. It builds Cura, starts a temporary local server, runs the tests, and closes the server. The first run can take several minutes.
4. Run the template geometry audit with `npm.cmd run test:templates:layout`. Run unit tests with `npm.cmd test`.
5. Open `artifacts\ux-e2e\cura-ux-e2e-results.md` to read the latest local browser results. Individual captures and JSON results are in the same folder.

Run `npm.cmd run dev` to use the app interactively. Open the local address printed by Vite.

The browser suite uses a deterministic product import and exchange-rate fixture. It checks the application in Chromium at twelve viewport sizes, with touch input on the mobile profiles. The template report retains review flags where text and object frames intersect. A grid behind a caption and a product covering a caption both trigger the same geometric rule.
