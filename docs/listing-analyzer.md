# Airbnb listing analyzer (`/listing-analyzer`)

Owners paste their Airbnb listing link and get a score out of 100, broken into five categories, with specific fixes and a "how we'd fix this" note from Hawaii Vacation Homes under every category that scores below 70. Results show right away with no email; the free listing review form sits under them.

## How it works

1. **`/api/listing-lookup`** checks the link, then reads the listing through Apify's [Airbnb Rooms URLs Scraper](https://apify.com/tri_angle/airbnb-rooms-urls-scraper). This site never loads Airbnb pages itself. The listing comes back signed so the next step can trust it. Lookups are cached per listing for an hour on each server instance.
2. **`/api/listing-score`** scores it:
   - **Photos** and **Title & Description**: Claude looks at the first 10 photos in order plus the title, description and captions (`api/_lib/assess.ts`).
   - **Reviews & Reputation**, **Listing Completeness**, **Host Profile**: fixed rules (`src/lib/listingAnalyzer/score.ts`), so the same listing always gets the same score there.
   - Overall = weighted average (photos 25, title & description 20, reviews 25, completeness 15, host 15). Categories that couldn't be read are left out of the average.
3. If the lookup fails, the page asks the owner for their title, description, rating, review count and badges, and scores what it can (no photos or completeness in that case).

When someone finishes, the page pushes `listing_analyzer_complete` (with `listing_score`) to the dataLayer. It is not a Lead; the Lead still comes from the form.

## Setup (needs accounts in your name)

1. **Apify**: create an account at apify.com and copy your API token from the Apify Console.
2. **Anthropic**: create an API key in the Anthropic Console (console.anthropic.com).
3. **Vercel**: in this project's Environment Variables, add these for Preview and Production:
   | Name | Value |
   |---|---|
   | `APIFY_TOKEN` | your Apify API token |
   | `ANTHROPIC_API_KEY` | your Anthropic API key |
   | `LISTING_SIGNING_SECRET` | any long random string (keeps the scoring step from being used on made-up listings) |
   Optional: `ANTHROPIC_MODEL` (defaults to `claude-opus-5-5`), `APIFY_ACTOR_ID` (to swap in another Apify actor with the same input).
4. Redeploy the preview and run a few real Maui listings, including your own.
5. **Spending caps (recommended)**: set a monthly spending limit in both Apify's and Anthropic's billing settings, and consider a rate limit rule on `/api/listing-` paths in Vercel's firewall. The functions have a basic per-visitor limit (6 analyses per 10 minutes), but serverless instances don't share memory, so it isn't a hard cap.

## Costs

- **Apify**: the actor's page lists it from $1.95 per 1,000 listings (checked Dec 3, 2026). Apify's free monthly credit should cover early volume.
- **Claude**: each analysis sends up to 10 photos plus the listing text at low effort. My estimate is in the range of 5 to 15 cents per analysis; check the first few runs in the Anthropic Console's usage page and adjust from there. Lowering cost: send fewer photos (`MAX_PHOTOS` in `api/_lib/assess.ts`) or set `ANTHROPIC_MODEL` to a smaller model.

## Things to check on the first real runs

- **Field names.** Apify only documents part of this actor's output, so `src/lib/listingAnalyzer/normalize.ts` reads each field from the names it is known or likely to use. Look at one real result in the Apify Console and confirm title, description, photos and captions, rating, review count, Guest Favorite, Superhost, host bio and amenities all come through. Anything missing shows up as "unknown" rather than a bad score.
- **Host review count.** The actor's page doesn't promise the host's total review count. If it's missing, the host score falls back to years hosting. The actor's `enrichUserProfiles` option may add it, at extra cost and time.
- **Timing.** Each step is allowed 60 seconds (`vercel.json`). If lookups regularly take longer, raise `maxDuration` (your Vercel plan sets the ceiling).

## Airbnb's terms

Airbnb's terms of service say not to use "bots, crawlers, scrapers, or other automated means to access or collect data". Apify does the reading, not this site or your Airbnb accounts, but the practical risk is that the actor stops working for a while when Airbnb changes its site. The fallback questions keep the page usable when that happens.

## Before launch

- Swap `FORM_ID` in `src/pages/ListingAnalyzerPage.tsx` for a dedicated "Listing Analyzer - Free Review" form in LeadConnector so these leads are tracked separately.
- Read through a handful of results to make sure the tone and scores feel right for Maui listings.
