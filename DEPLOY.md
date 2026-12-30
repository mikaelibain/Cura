# Putting Cura on your own Cloudflare account

You only need this if you host Cura yourself instead of (or as well as) ChatGPT Sites.

## What you need

- A Cloudflare account, with two-factor sign-in turned on.
- Node.js 22.12 or newer on your computer.
- A domain name is optional. Cloudflare gives you a free test address.

## Steps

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

## Reported boards

When someone presses Report on a shared board, a note appears in the `cura-shares` storage under `reports/`, named with the board's ID. To take that board down, delete the file under `shares/` with the same ID. Nobody is emailed, so look every few days.
