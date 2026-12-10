import type { CategoryKey } from "./types";

/**
 * How Hawaii Vacation Homes helps in each category. Shown under a category
 * when it scores low. Every claim here comes from the site's own pages
 * (ManagementPage, ComparisonSection, CLAUDE.md). Keep it that way: no fee
 * talk, no "100% retention", no em dashes.
 */
export const HVH_HELP: Record<CategoryKey, { heading: string; body: string }> = {
  photos: {
    heading: "Professional photography is included",
    body: "New owners get professional photography included, and we put your strongest shots first so the listing makes its case in the first few photos.",
  },
  titleDescription: {
    heading: "SEO-optimized listings",
    body: "We write SEO-optimized titles and descriptions that lead with what makes your home special, so it shows up in more searches and turns more views into bookings.",
  },
  reviews: {
    heading: "A team built for 5-star stays",
    body: "Our homes average 4.95 stars across 900+ five-star reviews, with rapid guest communication, 24/7 message monitoring and detailed house manuals.",
  },
  completeness: {
    heading: "Full listing optimization",
    body: "Listing optimization is part of how we manage every home, so the photos, amenities and the details guests ask about are covered from day one.",
  },
  host: {
    heading: "Boutique, local hosting",
    body: "Your guests get a local Maui team and a 24/7 emergency contact, with hands-on, personalized care for every property.",
  },
};
