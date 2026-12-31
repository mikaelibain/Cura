# What Cura costs to run

Prices checked December 30, 2026, in US dollars. Canadian figures use about 1.43.

| People active in a month | Database (Supabase) | Product lookups (Firecrawl) | Website (Cloudflare) | Email (Resend) | Total US$ | About C$ |
| --- | --- | --- | --- | --- | --- | --- |
| Building, just you | 0 | 0 | 5 | 0 | 5 | 7 |
| 100 | 25 | 19 | 5 | 0 | 49 | 70 |
| 1,000 | 25 | 39 | 5 | 0 | 69 | 99 |
| 10,000 | 25 | 317 | 5 | 20 | 367 | 525 |
| 100,000 | 29 or more | 2,249 | 14 | 20 | 2,312 or more | 3,300 or more |

Not included: the web address, picture search (US$5 for 1,000 searches after a monthly credit) and a bigger database computer, which 100,000 people would need.

## What this assumes for each active person

- 10 products imported a month. Half need the paid reader, at 5 Firecrawl credits each.
- Four people in ten ask for one sign-in email.
- 1.5 canvases of 60 products, about 41 KB each, with 5 earlier copies kept.
- 300 requests to the website.

These are guesses until real people use Cura. Replace them with the numbers on your admin page after the beta.

## What it means

- **Product lookups are nearly the whole bill as Cura grows.** The free store reading, the 30-minute memory for repeat links and the limits per person all exist to keep it down.
- Firecrawl's free 1,000 credits are only about 200 lookups. The daily check emails you at 80% of that. Set PAID_LOOKUPS_LIMIT when you change plan.
- PAID_LOOKUPS_PER_DAY (300 unless you change it) is a ceiling for the whole site. At 5 credits each that is 1,500 credits a day. SEARCHES_PER_DAY (300) and LINK_CHECKS_PER_DAY (3,000) do the same for Brave and Google. People without an account can use two thirds of each, so a flood of strangers never uses up what is left for members.
- The free database holds 500 MB. With earlier copies that is roughly 1,000 to 2,000 busy accounts. The free plan has no backups and pauses after a quiet week, so use Pro before inviting people.

## Speed, measured on a practice database

20,000 accounts and 40,000 canvases on one ordinary computer:

| What | Time in the database |
| --- | --- |
| List my canvases | 0.1 ms |
| Open a canvas | 0.1 ms |
| Save a typical canvas | 1 ms |
| Save the largest allowed canvas (500 products) | 6 ms |
| Admin page | 0.8 s |

The real service adds the trip over the internet.
