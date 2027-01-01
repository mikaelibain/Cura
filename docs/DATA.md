# What Cura keeps, where and for how long

| What | Where | How long |
| --- | --- | --- |
| Email address, and the name and picture Google shares | Supabase, Canada | Until the account is deleted |
| Canvases, boards, products | Supabase, Canada | Until deleted, then up to 30 days |
| Earlier versions | Supabase, Canada | The last 10 for each canvas |
| Saved links to shared boards | Supabase, Canada | Until removed |
| Imports used each month | Supabase, Canada | About 3 months |
| Shared boards | Cloudflare R2, may be outside Canada | Until revoked, or 7 or 30 days if chosen |
| Reports about a board (time only) | Cloudflare R2 | Until you decide |
| Visitor's scrambled daily code | Cloudflare R2 | About a day |
| Scrambled links that were safety-checked, never who | Cloudflare R2 | 3 days |
| Feedback, and an email if one was given | Cloudflare R2 | Until dealt with, 90 days at most |
| Monthly group totals (brand, store, kind, price range, country; type, format, scent, ingredients, claims and hair a product is made for; bought, removed, price-checked; two types on one board) | Supabase, Canada | 2 years. Groups under 20 are erased when the month ends |
| Daily totals, never about a person | Supabase, Canada | 2 years |
| What the admin did | Supabase, Canada | 1 year |
| The version of a canvas that was set aside after a change on another device | The person's own browser | 7 days, or until sign-out |
| Sizes, measurements, settings, guests' boards | The person's own browser | Guests' boards: 14 days |

## Companies that handle data for Cura

| Company | Why | What it receives |
| --- | --- | --- |
| Supabase | Accounts and canvases | Everything in the account |
| Cloudflare | Website, shared boards, bot check | Requests, shared boards, technical details |
| Google | Sign-in, and the dangerous-link check | Email and name at sign-in. Product links when the check is on |
| Resend | Sign-in and alert emails | Email address |
| Firecrawl | Reading difficult store pages | The product link |
| Brave | Picture search | The words typed |
| ExchangeRate-API | Currency rates | Nothing about a person |

Keep this list, the privacy page and the code saying the same thing.

## Someone asks for their data, or to be deleted

They can do both themselves in the Account menu. If they write to you instead, check that the email comes from the account's address and point them there. Quebec and federal rules give 30 days to answer.

## Group totals: rules before showing or selling any

- Use only what the admin page shows. It already leaves out groups counted fewer than 20 times. For anything published or sold, use groups of 100 or more.
- Say "saved 40 times", never "40 people". Cura does not know how many people it was.
- Never join one total to another, add a town or an age, or answer a question about one shop's or one person's customers.
- Never hand over boards, emails, shared links or the database.
- A new kind of total needs the privacy page changed first.
- Describe products, never people: "products for coily hair", never "Black customers". No total may guess ethnicity, health, pregnancy, faith, sexuality or politics.
- The private list in `src/productLabels.mjs` keeps such products out of every total. Add to it when in doubt.
- Anything that follows one person over time, such as "28% of shoppers", needs their yes first. Cura does not do that today.
- The admin page's "came back" numbers use the time the sign-in service last renewed a sign-in. They are counted, never listed.

## Privacy by region: what is built and what needs a lawyer

This is a working list, not legal advice.

| Where | Built | Still to do |
| --- | --- | --- |
| Canada | Download, delete, correct, a way to complain, breach steps in OPERATIONS.md | Contact address |
| Quebec | No tracking to refuse, least data by default | Publish the title and contact details of the person in charge of privacy. Written privacy assessment for information kept outside Quebec. French version |
| United States | Nothing sold about a person, Global Privacy Control respected, 18 and over | Check California again if Cura passes 100,000 Californians or large revenue |
| European Union, United Kingdom | The same choices as everyone, no counting on the device | Not a launch market. Before advertising there: a representative in the EU and UK, contracts with each service, and a lawyer |
