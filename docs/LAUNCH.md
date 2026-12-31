# From test site to launch

## Private beta: 25 to 50 adults, about two weeks

Invite people who already buy beauty products and keep lists. Tell them it is a test and where to write.

Ask each of them to:
1. Paste five products from stores they really use.
2. Make a board and share it.
3. Come back on another day, on another device.

Watch on /admin:

| Number | Good enough to launch |
| --- | --- |
| Imports complete or partly complete | 8 in 10 |
| Canvases that could not be saved | 0 |
| Screens that crashed, server errors | None left unexplained |
| People who came back after a week | 1 in 4 |

These targets are a starting point, not a rule. During the beta, fix what stops people. Leave cosmetic changes for later.

Real devices to try once: iPhone Safari, Android Chrome, an iPad, Windows Edge.

## The day before

- [ ] Supabase is on Pro, and one backup has been restored as a trial
- [ ] Contact address is on the help, privacy, terms and copyright pages. Set it in GitHub: Settings, Secrets and variables, Actions, Variables, `CONTACT_EMAIL`, then publish
- [ ] Cloudflare Workers is on the paid plan (US$5 a month). The free plan stops at 100,000 server visits a day and 10 ms of work each, and large store pages need more
- [ ] Cura has its own web address, so Cloudflare's flood protection settings can be used
- [ ] A lawyer has read the privacy page, terms and copyright page. Ask them about Quebec too: a French version, a privacy assessment for keeping data outside Quebec, and naming a privacy officer
- [ ] Google sign-in is published, not in testing
- [ ] Sign-in email works with a Gmail and an Outlook address
- [ ] /admin shows every service as set up
- [ ] Spending limits are set at Firecrawl, Brave, Google Cloud and Cloudflare
- [ ] You have tried the rollback once

## Launch

1. GitHub: Actions, Publish Cura, production.
2. Open the site in a private window. Sign up, add a product, share, delete the account.
3. Watch /admin for the first hour, that evening, and every day for a week.
4. Tell one community at a time, so a problem stays small.
