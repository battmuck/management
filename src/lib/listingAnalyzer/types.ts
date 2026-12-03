/**
 * Shared types for the Airbnb listing analyzer.
 * Used by the browser page (src/pages/ListingAnalyzerPage.tsx) and the
 * Vercel functions in /api. Keep this file free of React and Node imports.
 */

export interface ListingPhoto {
  url: string;
  caption: string | null;
}

/** The listing as the analyzer sees it, whatever source it came from. */
export interface ListingData {
  id: string;
  url: string;
  title: string;
  description: string;
  photos: ListingPhoto[];
  /** Overall guest rating out of 5, or null for a listing with no rating yet. */
  rating: number | null;
  reviewsCount: number | null;
  guestFavorite: boolean | null;
  superhost: boolean | null;
  hostName: string | null;
  /** Reviews across all of the host's listings, when the source gives it. */
  hostReviewCount: number | null;
  hostYears: number | null;
  hostAbout: string | null;
  /** Count of amenities marked available, or null when unknown. */
  amenitiesCount: number | null;
  propertyType: string | null;
  personCapacity: number | null;
  location: string | null;
  /** "lookup" when read from the listing, "owner" when the owner typed it in. */
  source: "lookup" | "owner";
}

export type CategoryKey =
  | "photos"
  | "titleDescription"
  | "reviews"
  | "completeness"
  | "host";

export interface CategoryResult {
  key: CategoryKey;
  label: string;
  /** 0 to 100, or null when this category couldn't be scored. */
  score: number | null;
  grade: Grade | null;
  verdict: string;
  strengths: string[];
  fixes: string[];
}

export type Grade = "Strong" | "Good" | "Needs work" | "Weak";

/** What Claude returns for the two categories that need judgment. */
export interface AiAssessment {
  photos: AiCategory | null;
  titleDescription: AiCategory;
  bestFeatures: string[];
  summary: string;
}

export interface AiCategory {
  score: number;
  verdict: string;
  strengths: string[];
  fixes: string[];
}

export interface AnalysisResult {
  listing: Pick<ListingData, "id" | "url" | "title" | "source"> & {
    thumbnail: string | null;
  };
  overall: number;
  overallGrade: Grade;
  summary: string;
  bestFeatures: string[];
  categories: CategoryResult[];
}

/** Response of POST /api/listing-lookup */
export type LookupResponse =
  | { ok: true; listing: ListingData; signature: string }
  | { ok: false; reason: "invalid_url" | "rate_limited"; message: string }
  | { ok: false; reason: "lookup_failed"; message: string; listingUrl: string };

/** Response of POST /api/listing-score */
export type ScoreResponse =
  | { ok: true; result: AnalysisResult }
  | { ok: false; reason: string; message: string };
