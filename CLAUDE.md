# Hawaii Vacation Homes

Boutique Maui vacation rental property management company. This is a conversion-focused marketing site with one primary goal: get Maui property owners to submit the lead form.

## Copy Style Rules
- **No em dashes** — do not use em dashes (—) anywhere in copy. Use a period, comma, or rewrite the sentence instead.

## Business Context

### What the company does
Boutique vacation rental property management on Maui. No hidden fees, personalized service — positioned against large-scale operators like Vacasa and MyPerfectStays.

### Core differentiators (use these when writing copy)
- **24% above Maui market average** revenue earned for owners in 2026 (was 18%, then 26% for 2025; updated Dec 2026 per Matt)
- **1 in 3 owners have multiple homes with us**, and about 80% of new owners come by referral. Do not claim 100% owner retention (an owner has left).
- **Transparent pricing, no hidden fees.** Do not claim "no onboarding fee", "no markups" or "one flat fee" (we charge an onboarding fee and may add disclosed markups).
- **Boutique model** — direct owner relationships, not a call center

### Primary audience
Maui vacation rental owners — ideally owners of premium properties who want to maximize revenue. Most are mainland investors or second-home owners who don't live on Maui full-time.

### Secondary audience
Real estate agents who close Maui vacation rental sales and can refer new owners to us.

### Lead flow
After form submission our team calls the owner to learn about the property and goals, then shares the revenue estimate after the call. Promise on the site: "Our team will reach out within 1 business day." Do not promise email or 24 hours.

### Voice
Write as a team and a business ("we", "our team"), not as one person. Do not name Matt in new copy. Sales phone: 808-495-0907 (`src/config/contact.ts`).

## Referral Program (`/referral`)

What agents receive when they refer an owner who signs a management agreement:

1. **$1,200 referral fee** paid on signed management agreement
2. **Buy/sell referrals back** — we don't sell properties, so we send any owner transactions back to the referring agent
3. **Guest lead source** — a section in every property guest guide refers guests who want to buy/sell to the agent (the managed property becomes an ongoing lead source)
4. **Free revenue estimates** — available on request for any property, useful for agent pitches

## Roadmap

- **Revenue comparison widget** — built and live as `EarningsCalculator.tsx`, embedded on all competitor pages between `BenefitsSection` and `TestimonialsSection`.

## Stack

- **React 18** + **TypeScript** + **Vite**
- **Tailwind CSS** + shadcn/ui (trimmed — only `button`, `toast`, `toaster`, `sonner`, `tooltip` remain)
- **React Router v6** for routing
- **npm** for package management (not bun — ignore `bun.lock` if it reappears)
- **Vercel** for hosting (`vercel --prod` to deploy)

## Project Structure

```
src/
  components/       # Page sections (Header, HeroSection, Footer, etc.)
  components/ui/    # Shadcn primitives — only kept what's used
  config/
    competitors.ts  # Single source of truth for all competitor pages
  hooks/
    use-toast.ts    # Toast hook (used by ui/toaster)
  lib/
    utils.ts        # cn() helper
  pages/
    CompetitorPage.tsx   # Dynamic competitor comparison page (/:competitorSlug)
    JobsPage.tsx         # /jobs
    ReferralPage.tsx     # /referral
    NotFound.tsx         # 404
  index.css         # Design tokens (CSS vars), Tailwind base
  App.tsx           # Router + providers
  main.tsx          # Entry point
public/             # Static assets (favicon, OG images, robots.txt)
```

## Routing

| Route | Page |
|---|---|
| `/` | Redirects to `/myperfectstays` |
| `/:competitorSlug` | `CompetitorPage` — renders if slug exists in `competitors.ts`, otherwise redirects home |
| `/jobs` | Jobs/hiring page |
| `/referral` | Agent referral program |

## Adding a Competitor Page

Only one file to edit: `src/config/competitors.ts`

```ts
vacasa: {
  slug: "vacasa",
  name: "Vacasa",
  tagline: "Vacasa vs Hawaii Vacation Homes",
  heroHeadline: "Choosing the Right",
  heroSubheadline: "Maui Property Manager?",
  metaTitle: "Hawaii Vacation Homes vs Vacasa",
  metaDescription: "Compare Hawaii Vacation Homes to Vacasa. ...",
  formId: "JXIHFP8UKDl66myqY3K5",       // optional — omit to use default MyPerfectStays form
  formName: "Property Management - Vacasa", // optional — label for LeadConnector attribution
},
```

No routing or component changes needed — `/:competitorSlug` handles it automatically.

If `formId`/`formName` are omitted, both forms fall back to the default MyPerfectStays form (`NIkdCb3EJxwZ7DtCplGq`).

## Design System

- **Fonts**: Jost (headings) + Open Sans (body) via Google Fonts
- **Colors**: Primary teal `hsl(173 27% 46%)`, background cream `hsl(30 43% 97%)`
- **CSS variables** defined in `src/index.css` under `:root`
- **Layout utilities**: `.section-padding`, `.container-narrow` (defined in `index.css`)

## External Integrations

| Service | Location | ID |
|---|---|---|
| LeadConnector form (MyPerfectStays) | HeroSection + ContactFormSection | `NIkdCb3EJxwZ7DtCplGq` |
| LeadConnector form (Vacasa) | HeroSection + ContactFormSection | `JXIHFP8UKDl66myqY3K5` |
| Elfsight reviews widget | GuestReviewsSection | `25f1a7c3-19e2-415c-8096-ddcaa436db9e` |

Form IDs are configured per-competitor in `competitors.ts` via `formId`/`formName` fields. Both are embedded as iframes/scripts — no API keys needed in this repo.

## Common Commands

```bash
npm run dev       # Start dev server (localhost:8080)
npm run build     # Production build → dist/
npm run lint      # ESLint
vercel --prod     # Deploy to production
```

## Key Decisions

- `Index.tsx` was removed — the `/` route redirects directly to `/myperfectstays`, so the page was dead
- shadcn/ui was trimmed to only the 5 components actually used — don't re-add components unless they're needed
- `lovable-tagger` was removed from `vite.config.ts` — this was a Lovable platform plugin, not needed
- `dist/` is gitignored — Vercel builds from source, never commit the dist folder
