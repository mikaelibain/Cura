# Putting Cura on your own Cloudflare account

You only need this if you host Cura yourself instead of (or as well as) ChatGPT Sites.

## What you need

- A Cloudflare account, with two-factor sign-in turned on.
- Node.js 22.12 or newer on your computer.
- A domain name is optional. Cloudflare gives you a free test address.

## The easy way: from GitHub

Add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to the repository, then use Actions, Publish Cura, Run workflow. "staging" is a separate test site with its own Supabase project and storage. See the comments in `.github/workflows/deploy.yml`.

Other guides: `docs/OPERATIONS.md` (daily care, undo, emergencies), `docs/COSTS.md`, `docs/DATA.md`, `docs/LAUNCH.md`.

## Steps from your own computer

Run these in the Cura folder, one at a time.

1. Install the project:

       npm ci

2. Sign in to Cloudflare:

       npx wrangler@4 login

3. Create the storage for shared boards (Cloudflare may ask for a payment card to switch storage on):

       npx wrangler@4 r2 bucket create cura-shares

4. Add your keys. Each command asks you to paste the key. Never put a key in a file.

       npx wrangler@4 secret put FIRECRAWL_API_KEY
       npx wrangler@4 secret put BRAVE_SEARCH_API_KEY

   The second one is only for picture search. Without it the button stays hidden.

5. Publish:

       npx wrangler@4 deploy

6. For your own domain: in the Cloudflare dashboard open Workers & Pages, then cura, then Settings, then Domains & Routes.

## Check it worked

- Open `your-address/api/health`. It should show `{"ok":true}`.
- Add a normal product link and see it appear.
- Add `https://nudity.testcategory.com/` as a link. Cura should say the site can't be added. This is Cloudflare's own harmless test address for the adult filter.
- Share a board, open the link in a private window, then revoke it.
- Open `your-address/privacy.html` and `your-address/terms.html`.

## Settings to check in Cloudflare

- **Plan:** the free plan allows very little processing time per request (10 ms), so importing may fail on large store pages. The paid Workers plan starts at US$5 a month.
- **Alerts:** turn on billing and usage notifications.
- **Attacks:** Cloudflare's basic DDoS protection is on automatically. If you use your own domain, also look at the bot protection options.

## Emergency off switches

In Workers & Pages, cura, Settings, Variables, add one of these with the value `on`:

| Name | What it stops |
| --- | --- |
| `IMPORTS_OFF` | All link importing |
| `PAID_IMPORTS_OFF` | Only the paid reader |
| `IMAGES_OFF` | Loading store pictures |
| `SHARING_OFF` | Creating and opening shared boards |
| `SEARCH_OFF` | Picture search |

Delete the variable to turn the feature back on.

## Safety extras (each is off until its key is set)

| What | What to set in Cloudflare (as Secrets) |
| --- | --- |
| Dangerous-link check | `GOOGLE_WEB_RISK_API_KEY`, from Google Cloud with the Web Risk API switched on. Restrict the key to that API and set a budget alert. |
| Email when a board is reported | `RESEND_API_KEY` and `ALERT_EMAIL` (your address). Until your own domain is verified in Resend, use the address you signed up to Resend with. Then set `ALERT_FROM`, for example `Cura <hello@mail.your-address>`. At most 10 emails a day. |

**Admin page:** open `your-address/admin`. To make yourself the admin, sign in to Cura once, then run this in the Supabase SQL Editor with your own email:

    insert into private.admins select id from auth.users where email = 'you@example.com';

**Counting:** running `database/05-admin-and-counts.sql` shows a value once. Add it in Cloudflare as the Secret `COUNTS_KEY`. Lost it? Make up a long random one, run `update private.settings set value = encode(sha256(convert_to('your-new-value', 'UTF8')), 'hex') where name = 'counts_key';` and put the same value in Cloudflare.

**Bot check on email sign-in:** in Cloudflare open Turnstile and add a widget for your address. Put the site key in `src/account/config.ts` (between the empty quotes after `VITE_TURNSTILE_SITE_KEY ||`) and publish. Only after that, put the secret key in Supabase under Authentication, Bot and Abuse Protection, and switch it on. In the other order, email sign-in stops working.

**Paid product lookups:** an account gets 30 a month, counted in the database. A visitor without an account gets 15 a day.

**Group totals:** run `database/07-group-totals.sql` once. Until then Cura works as usual and the admin page says it is waiting.

**Daily clean-up:** runs by itself. It removes expired share links and old visitor counts. The database has its own (database/04).

## Reported boards

When someone presses Report on a shared board, a note appears in the `cura-shares` storage under `reports/`, named with the board's ID. Take it down from the admin page, or with the link in the alert email. If neither is set up, delete the file under `shares/` with the same ID, and look every few days.
