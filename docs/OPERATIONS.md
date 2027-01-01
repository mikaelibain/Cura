# Looking after Cura

## Every day (2 minutes)

You get an email only if something needs a look. Open /admin when it comes, or every few days anyway.

## Every week

- /admin: Needs a look, whether new people come back, and what is growing.
- Supabase, Reports: database size.
- /admin, Messages: feedback people sent from inside Cura. Answer, then press Done. Messages are erased after 90 days.
- Firecrawl, Cloudflare and Google Cloud: spending.

## Every month

- GitHub: accept the Dependabot updates whose tests are green.
- Supabase, Advisors: fix anything marked as an error.
- Check that you can still sign in to every service, and that two-step sign-in is on.
- Try restoring a backup into the test project (below).

## Undo a bad release

1. Cloudflare, Workers & Pages, cura, Deployments.
2. Open the menu beside the last good version and choose Rollback.

This takes seconds and does not touch anyone's boards. Database changes are only ever added as a new numbered file, so an older website keeps working with a newer database.

## Backups

- Supabase Pro keeps daily backups for 7 days. The free plan has none.
- To make your own copy: `npx supabase@latest db dump --db-url "<connection string>" --data-only -f backup.sql`. Keep it somewhere private.
- **Never put a backup in GitHub.** This repository is public, and so are its workflow files.

## If something goes wrong

**Stop it first.** In Cloudflare, Workers & Pages, cura, Settings, Variables, add the switch with the value `on`:
IMPORTS_OFF, PAID_IMPORTS_OFF, GUEST_PAID_OFF, IMAGES_OFF, SHARING_OFF or SEARCH_OFF. To stop new accounts: Supabase, Authentication, Sign In / Providers, switch off "Allow new users to sign up".

| What happened | What to do |
| --- | --- |
| A key leaked | Make a new one at that service, put it in Cloudflare, delete the old one. Then look at that service's usage |
| Someone abuses Cura | /admin, Pause an account. It takes their shared boards down too |
| Someone is using up paid lookups | /admin, Limits today. In Cloudflare set GUEST_PAID_OFF to on, so only people with an account can use them |
| Flooded with visits | With your own web address: Cloudflare, your site, Security, turn on Under Attack mode. On the free workers.dev address there is no such switch, so use the switches above. Code, fonts and icons are served by Cloudflare itself and never count toward your limit |
| The database does not answer | Supabase status page. On the free plan, open the project to wake it |
| Someone may have seen another person's data | Follow the list below |

**If personal information may have leaked**

1. Stop the cause, and write down what you saw and when. Don't delete logs.
2. Work out whose information, and what kind.
3. Get legal help the same day. Canadian law requires a report to the Privacy Commissioner, and telling the people affected, as soon as feasible when there is a real risk of significant harm. Quebec has its own regulator, the CAI.
4. Keep a record of it even when no report is needed. Federal rules ask for 24 months, and Quebec for a register kept 5 years.
5. Fix the cause and add a test for it.

## Protect the main branch

GitHub, Settings, Rules, New branch ruleset: target main, require status checks "test" and "browsers", block force pushes.
