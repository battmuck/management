import type {
  AiAssessment,
  AnalysisResult,
  CategoryKey,
  CategoryResult,
  Grade,
  ListingData,
} from "./types";

/**
 * Scoring for the listing analyzer.
 *
 * Reviews, completeness and host profile are scored here with fixed rules, so
 * the same listing always gets the same score in those areas. Photos and the
 * title and description need judgment and come from Claude (see
 * api/_lib/assess.ts); this file only clamps and merges them.
 */

export const CATEGORY_LABELS: Record<CategoryKey, string> = {
  photos: "Photos",
  titleDescription: "Title & Description",
  reviews: "Reviews & Reputation",
  completeness: "Listing Completeness",
  host: "Host Profile",
};

/** How much each category counts toward the overall score. */
export const CATEGORY_WEIGHTS: Record<CategoryKey, number> = {
  photos: 25,
  titleDescription: 20,
  reviews: 25,
  completeness: 15,
  host: 15,
};

/** Categories under this score get the "how we'd fix it" panel opened. */
export const NEEDS_HELP_BELOW = 70;

export const gradeFor = (score: number): Grade =>
  score >= 85 ? "Strong" : score >= 70 ? "Good" : score >= 50 ? "Needs work" : "Weak";

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

function category(
  key: CategoryKey,
  score: number | null,
  verdict: string,
  strengths: string[],
  fixes: string[],
): CategoryResult {
  const s = score === null ? null : clamp(score);
  return {
    key,
    label: CATEGORY_LABELS[key],
    score: s,
    grade: s === null ? null : gradeFor(s),
    verdict,
    strengths,
    fixes,
  };
}

export function scoreReviews(l: ListingData): CategoryResult {
  const strengths: string[] = [];
  const fixes: string[] = [];
  let score = 0;

  const r = l.rating;
  if (r === null) {
    score += 15;
    fixes.push("There's no overall rating showing yet. The first handful of reviews shape how guests and Airbnb's search see the listing, so early stays need extra care.");
  } else if (r >= 4.9) {
    score += 45;
    strengths.push(`A ${r.toFixed(2)} rating is excellent.`);
  } else if (r >= 4.8) {
    score += 38;
    strengths.push(`A ${r.toFixed(2)} rating is solid.`);
    fixes.push("Getting from the low 4.8s to 4.9+ usually comes down to cleanliness, check-in and communication details.");
  } else if (r >= 4.7) {
    score += 30;
    fixes.push(`A ${r.toFixed(2)} rating is below what many guests filter for. Look at recent reviews for the issues that keep coming up.`);
  } else if (r >= 4.5) {
    score += 20;
    fixes.push(`A ${r.toFixed(2)} rating will cost you bookings. Recent reviews will show what guests want fixed first.`);
  } else {
    score += 10;
    fixes.push(`A ${r.toFixed(2)} rating is a serious drag on bookings and should be the first thing to fix.`);
  }

  const c = l.reviewsCount;
  if (c === null) {
    score += 10;
  } else if (c >= 100) {
    score += 35;
    strengths.push(`${plural(c, "review")} gives guests plenty of confidence.`);
  } else if (c >= 50) {
    score += 28;
    strengths.push(`${plural(c, "review")} is a good track record.`);
  } else if (c >= 25) {
    score += 22;
    fixes.push(`${plural(c, "review")} is a start. More booked stays and a steady ask for reviews will build trust faster.`);
  } else if (c >= 10) {
    score += 15;
    fixes.push(`With ${plural(c, "review")}, many guests will pick a listing with a longer track record.`);
  } else {
    score += c >= 3 ? 8 : 3;
    fixes.push(`With ${plural(c, "review")}, building a track record is the priority.`);
  }

  if (l.guestFavorite === true) {
    score += 20;
    strengths.push("It has the Guest Favorite badge.");
  } else if (l.guestFavorite === false) {
    fixes.push("It isn't marked a Guest Favorite. That badge goes to homes with top ratings, reviews and reliability.");
  }

  const verdict =
    score >= 85
      ? "Guests have a strong reason to trust this listing."
      : score >= 70
        ? "Good reputation, with room to stand out more."
        : "Reviews are holding this listing back.";
  return category("reviews", score, verdict, strengths, fixes);
}

export function scoreCompleteness(l: ListingData): CategoryResult {
  if (l.source === "owner") {
    return category("completeness", null, "We need to read the listing itself to check this.", [], []);
  }
  const strengths: string[] = [];
  const fixes: string[] = [];
  let score = 0;

  const n = l.photos.length;
  if (n >= 30) {
    score += 30;
    strengths.push(`${plural(n, "photo")} covers the home well.`);
  } else if (n >= 20) {
    score += 24;
    strengths.push(`${plural(n, "photo")} is a good set.`);
  } else if (n >= 12) {
    score += 16;
    fixes.push(`Only ${plural(n, "photo")}. Guests want to see every room, the view and the outdoor space.`);
  } else {
    score += 8;
    fixes.push(`Only ${plural(n, "photo")}. That's thin for a vacation rental, so guests can't picture the stay.`);
  }

  if (n > 0) {
    const captioned = l.photos.filter((p) => p.caption && p.caption.length > 3).length;
    const share = captioned / n;
    if (share >= 0.5) {
      score += 10;
    } else if (share >= 0.2) {
      score += 5;
      fixes.push("Most photos have no caption. Short captions help guests understand the layout.");
    } else {
      fixes.push("The photos have few or no captions. Short captions help guests understand the layout.");
    }
  }

  const a = l.amenitiesCount;
  if (a === null) {
    score += 12;
  } else if (a >= 40) {
    score += 25;
    strengths.push(`${a} amenities are listed.`);
  } else if (a >= 25) {
    score += 18;
    fixes.push(`${a} amenities are listed. Check that everything the home has is ticked, since guests filter on amenities.`);
  } else if (a >= 15) {
    score += 10;
    fixes.push(`Only ${a} amenities are listed. Guests filter on amenities, so anything missing hides you from searches.`);
  } else {
    score += 5;
    fixes.push(`Only ${a} amenities are listed, which is very few. Guests filter on amenities, so anything missing hides you from searches.`);
  }

  const d = l.description.length;
  if (d >= 800) {
    score += 20;
  } else if (d >= 400) {
    score += 14;
    fixes.push("The description is on the short side. Add the details guests ask about: beds, parking, beach gear, check-in.");
  } else if (d >= 150) {
    score += 8;
    fixes.push("The description is short. Guests have to guess about things that should be spelled out.");
  } else {
    score += 3;
    fixes.push("The description is very short or missing.");
  }

  const t = l.title.length;
  if (t >= 20) score += 15;
  else if (t > 0) {
    score += 7;
    fixes.push("The title is very short, which leaves search space unused.");
  } else {
    fixes.push("We couldn't find a title.");
  }

  const verdict =
    score >= 85
      ? "The listing is well filled out."
      : score >= 70
        ? "Mostly complete, with a few gaps."
        : "Important parts of the listing are thin or missing.";
  return category("completeness", score, verdict, strengths, fixes);
}

export function scoreHost(l: ListingData): CategoryResult {
  const strengths: string[] = [];
  const fixes: string[] = [];
  const known = l.superhost !== null || l.hostReviewCount !== null || l.hostYears !== null || l.hostAbout !== null;
  if (!known) {
    return category("host", null, "We couldn't read the host profile for this listing.", [], []);
  }

  let score = 0;
  if (l.superhost === true) {
    score += 40;
    strengths.push("The host is a Superhost.");
  } else if (l.superhost === false) {
    fixes.push("The host isn't a Superhost. That badge reflects response rate, cancellations and ratings, and guests notice it.");
  } else {
    score += 15;
  }

  if (l.hostReviewCount !== null) {
    const h = l.hostReviewCount;
    if (h >= 200) {
      score += 30;
      strengths.push(`The host has ${plural(h, "review")} across their listings.`);
    } else if (h >= 50) {
      score += 22;
      strengths.push(`The host has ${plural(h, "review")} across their listings.`);
    } else if (h >= 10) {
      score += 12;
      fixes.push(`The host profile has ${plural(h, "review")}. A longer track record makes guests more comfortable booking.`);
    } else {
      score += 5;
      fixes.push(`The host profile has only ${plural(h, "review")}, so guests have little to go on.`);
    }
  } else if (l.hostYears !== null) {
    const y = l.hostYears;
    if (y >= 5) {
      score += 30;
      strengths.push(`${plural(y, "year")} hosting shows experience.`);
    } else if (y >= 3) {
      score += 22;
    } else if (y >= 1) {
      score += 12;
      fixes.push("The host profile is fairly new, so guests have less history to go on.");
    } else {
      score += 5;
      fixes.push("The host profile is brand new, so guests have little history to go on.");
    }
  } else {
    score += 15;
  }

  const about = l.hostAbout ?? "";
  if (about.length >= 80) {
    score += 30;
    strengths.push("The host bio gives guests a sense of who they're booking with.");
  } else if (about.length > 0) {
    score += 15;
    fixes.push("The host bio is very short. A few friendly lines about who looks after the home help guests trust you.");
  } else {
    fixes.push("There's no host bio. A few friendly lines about who looks after the home help guests trust you.");
  }

  const verdict =
    score >= 85
      ? "The host profile builds trust."
      : score >= 70
        ? "A decent host profile that could do more."
        : "The host profile isn't helping guests trust the listing.";
  return category("host", score, verdict, strengths, fixes);
}

const noEmDash = (s: string) => s.replace(/\s*—\s*/g, ", ").replace(/\s*–\s*/g, " to ");

function fromAi(key: CategoryKey, ai: AiAssessment["photos"]): CategoryResult {
  if (!ai) {
    return category(key, null, "We couldn't look at the photos for this listing.", [], []);
  }
  return category(
    key,
    ai.score,
    noEmDash(ai.verdict),
    ai.strengths.slice(0, 4).map(noEmDash),
    ai.fixes.slice(0, 4).map(noEmDash),
  );
}

export function buildResult(listing: ListingData, ai: AiAssessment): AnalysisResult {
  const categories: CategoryResult[] = [
    fromAi("photos", ai.photos),
    fromAi("titleDescription", ai.titleDescription),
    scoreReviews(listing),
    scoreCompleteness(listing),
    scoreHost(listing),
  ];

  let total = 0;
  let weight = 0;
  for (const c of categories) {
    if (c.score === null) continue;
    total += c.score * CATEGORY_WEIGHTS[c.key];
    weight += CATEGORY_WEIGHTS[c.key];
  }
  const overall = weight ? clamp(total / weight) : 0;

  return {
    listing: {
      id: listing.id,
      url: listing.url,
      title: listing.title,
      source: listing.source,
      thumbnail: listing.photos[0]?.url ?? null,
    },
    overall,
    overallGrade: gradeFor(overall),
    summary: noEmDash(ai.summary),
    bestFeatures: ai.bestFeatures.slice(0, 5).map(noEmDash),
    categories,
  };
}
