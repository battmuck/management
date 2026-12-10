import { FormEvent, useEffect, useState } from "react";
import { CheckCircle, AlertTriangle, Loader2, Phone, Wrench } from "lucide-react";
import heroImage from "@/assets/hero-maui.jpg";
import logoHorizontal from "@/assets/logo-horizontal.png";
import { Button } from "@/components/ui/button";
import ContactFormSection from "@/components/ContactFormSection";
import TestimonialsSection from "@/components/TestimonialsSection";
import Footer from "@/components/Footer";
import { parseListingUrl } from "@/lib/listingAnalyzer/airbnbUrl";
import { HVH_HELP } from "@/lib/listingAnalyzer/hvhHelp";
import { SALES_PHONE, SALES_PHONE_TEL } from "@/config/contact";
import { NEEDS_HELP_BELOW } from "@/lib/listingAnalyzer/score";
import type {
  AnalysisResult,
  CategoryResult,
  ListingData,
  LookupResponse,
  ScoreResponse,
} from "@/lib/listingAnalyzer/types";

/**
 * Free Airbnb listing analyzer for the "listing audit" ads.
 *
 * The owner pastes their Airbnb link. /api/listing-lookup reads the listing
 * through Apify, /api/listing-score scores it, and the results show right
 * away with no email needed. Under the results, the form asks for a free
 * full listing review from the team.
 *
 * If the listing can't be read automatically, the page asks the owner a few
 * quick questions instead and scores what it can.
 *
 * FORM_ID: this uses the general management form for now. To track these
 * leads separately in LeadConnector, create a "Listing Analyzer - Free
 * Review" form there and put its id here.
 */
const FORM_ID = "RhDA78jWo8HwM8qSO3kN";
const FORM_NAME = "Property Management - General";
const FORM_SECTION_ID = "review-form";

type Phase =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "scoring"; title: string | null }
  | { kind: "fallback"; listingUrl: string; note: string }
  | { kind: "done"; result: AnalysisResult }
  | { kind: "error"; message: string };

const postJson = async <T,>(path: string, body: unknown): Promise<T> => {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  try {
    return (await res.json()) as T;
  } catch {
    return { ok: false, reason: "network", message: "Something went wrong. Please try again." } as T;
  }
};

const gradeTone = (score: number | null) =>
  score === null
    ? "text-muted-foreground"
    : score >= 85
      ? "text-emerald-700"
      : score >= 70
        ? "text-primary"
        : score >= 50
          ? "text-amber-700"
          : "text-red-700";

const barTone = (score: number) =>
  score >= 85 ? "bg-emerald-600" : score >= 70 ? "bg-primary" : score >= 50 ? "bg-amber-500" : "bg-red-600";

const ListingAnalyzerPage = () => {
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  // Fallback form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rating, setRating] = useState("");
  const [reviewsCount, setReviewsCount] = useState("");
  const [guestFavorite, setGuestFavorite] = useState(false);
  const [superhost, setSuperhost] = useState(false);

  useEffect(() => {
    document.title = "Free Airbnb Listing Analyzer for Maui Owners | Hawaii Vacation Homes";
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        "Paste your Airbnb link and see how your Maui listing scores on photos, title and description, reviews, completeness and host profile, plus what to fix first.",
      );
    }
  }, []);

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  const finish = (res: ScoreResponse) => {
    if (res.ok === true) {
      setPhase({ kind: "done", result: res.result });
      // Not a Lead: just lets GTM see that someone finished the analyzer.
      const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ event: "listing_analyzer_complete", listing_score: res.result.overall });
      setTimeout(() => scrollTo("results"), 50);
    } else {
      setPhase({ kind: "error", message: res.message });
    }
  };

  const analyze = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseListingUrl(url);
    if (parsed.ok === false) {
      setUrlError(parsed.message);
      return;
    }
    setUrlError(null);
    setPhase({ kind: "reading" });

    const lookup = await postJson<LookupResponse>("/api/listing-lookup", { url: parsed.url });
    if (lookup.ok === false) {
      if (lookup.reason === "lookup_failed") {
        setPhase({ kind: "fallback", listingUrl: lookup.listingUrl, note: lookup.message });
      } else {
        setPhase({ kind: "error", message: lookup.message });
      }
      return;
    }

    const listing: ListingData = lookup.listing;
    setPhase({ kind: "scoring", title: listing.title || null });
    finish(await postJson<ScoreResponse>("/api/listing-score", { listing, signature: lookup.signature }));
  };

  const analyzeOwnerInput = async (e: FormEvent) => {
    e.preventDefault();
    if (phase.kind !== "fallback") return;
    const listingUrl = phase.listingUrl;
    setPhase({ kind: "scoring", title: title || null });
    finish(
      await postJson<ScoreResponse>("/api/listing-score", {
        owner: { url: listingUrl, title, description, rating, reviewsCount, guestFavorite, superhost },
      }),
    );
  };

  const busy = phase.kind === "reading" || phase.kind === "scoring";

  return (
    <div className="min-h-screen bg-background">
      {/* ── Header ── */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-6">
          <a href="https://hawaiivacationhomes.com">
            <img src={logoHorizontal} alt="Hawaii Vacation Homes" className="h-10 md:h-12 shrink-0" />
          </a>
          <div className="flex items-center gap-4">
            <a
              href={SALES_PHONE_TEL}
              className="hidden md:flex items-center gap-2 text-sm font-sans font-medium text-foreground/70 hover:text-foreground transition-colors"
            >
              <Phone className="w-4 h-4" />
              {SALES_PHONE}
            </a>
            <Button size="sm" className="font-sans font-medium" onClick={() => scrollTo(FORM_SECTION_ID)}>
              Get a Free Review
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero with the link box ── */}
        <section className="relative pt-28 md:pt-36 pb-14 md:pb-20">
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: `url(${heroImage})` }}
          >
            <div className="absolute inset-0 bg-foreground/65" />
          </div>
          <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 text-center">
            <p className="text-primary-foreground font-sans text-sm md:text-base font-medium tracking-wide uppercase mb-3">
              Free for Maui Vacation Rental Owners
            </p>
            <h1 className="text-3xl md:text-5xl font-serif font-semibold text-primary-foreground mb-4 leading-tight">
              How Does Your Airbnb Listing Score?
            </h1>
            <p className="text-base md:text-lg text-primary-foreground/85 font-sans font-light mb-8">
              Paste your listing link. We'll score your photos, title and description, reviews, completeness and host profile, and show you what to fix first. No email needed.
            </p>

            <form onSubmit={analyze} className="bg-card rounded-xl shadow-lg p-3 md:p-4 flex flex-col md:flex-row gap-3 text-left">
              <label htmlFor="listing-url" className="sr-only">
                Your Airbnb listing link
              </label>
              <input
                id="listing-url"
                type="text"
                inputMode="url"
                autoComplete="url"
                placeholder="https://www.airbnb.com/rooms/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={busy}
                className="flex-1 rounded-lg border border-border bg-background px-4 py-3 font-sans text-base text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <Button type="submit" size="lg" className="font-sans font-medium" disabled={busy}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Analyze My Listing"}
              </Button>
            </form>
            {urlError && <p className="mt-3 text-sm font-sans text-primary-foreground">{urlError}</p>}
          </div>
        </section>

        {/* ── Progress ── */}
        {busy && (
          <section className="section-padding pt-10 pb-10">
            <div className="max-w-xl mx-auto px-4 text-center font-sans">
              <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-4" />
              <p className="text-lg text-foreground font-medium">
                {phase.kind === "reading" ? "Reading your listing..." : "Scoring your photos and description..."}
              </p>
              {phase.kind === "scoring" && phase.title && (
                <p className="text-muted-foreground mt-1">{phase.title}</p>
              )}
              <p className="text-sm text-muted-foreground mt-3">This can take up to a minute. Keep this page open.</p>
            </div>
          </section>
        )}

        {/* ── Error ── */}
        {phase.kind === "error" && (
          <section className="pt-10 pb-4">
            <div className="max-w-xl mx-auto px-4 text-center font-sans">
              <p className="text-foreground">{phase.message}</p>
            </div>
          </section>
        )}

        {/* ── Fallback: a few quick questions ── */}
        {phase.kind === "fallback" && (
          <section className="section-padding pt-10">
            <div className="max-w-2xl mx-auto px-4">
              <div className="bg-card border border-border rounded-2xl p-6 md:p-8 font-sans">
                <h2 className="text-2xl font-serif font-semibold text-foreground mb-2">A few quick questions instead</h2>
                <p className="text-muted-foreground mb-6">
                  {phase.note} Copy these from your listing and we'll score what we can.
                </p>
                <form onSubmit={analyzeOwnerInput} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" htmlFor="fb-title">Listing title</label>
                    <input id="fb-title" value={title} onChange={(e) => setTitle(e.target.value)} required
                      className="w-full rounded-lg border border-border bg-background px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" htmlFor="fb-desc">Description</label>
                    <textarea id="fb-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={6}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1" htmlFor="fb-rating">Star rating</label>
                      <input id="fb-rating" inputMode="decimal" placeholder="4.85" value={rating}
                        onChange={(e) => setRating(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1" htmlFor="fb-reviews">Number of reviews</label>
                      <input id="fb-reviews" inputMode="numeric" placeholder="120" value={reviewsCount}
                        onChange={(e) => setReviewsCount(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2" />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={guestFavorite} onChange={(e) => setGuestFavorite(e.target.checked)} />
                    My listing has the Guest Favorite badge
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={superhost} onChange={(e) => setSuperhost(e.target.checked)} />
                    I'm a Superhost
                  </label>
                  <Button type="submit" className="font-sans font-medium">Score My Listing</Button>
                </form>
              </div>
            </div>
          </section>
        )}

        {/* ── Results ── */}
        {phase.kind === "done" && <Results result={phase.result} onCta={() => scrollTo(FORM_SECTION_ID)} />}

        {/* ── Free review form ── */}
        <ContactFormSection
          formId={FORM_ID}
          formName={FORM_NAME}
          sectionId={FORM_SECTION_ID}
          heading="Want Us to Fix It for You?"
          subheading={
            phase.kind === "done"
              ? `Your listing scored ${phase.result.overall} out of 100. Tell us how to reach you and our team will send a free, detailed listing review with the changes that would earn you the most.`
              : "Tell us how to reach you and our team will send a free, detailed listing review with the changes that would earn you the most."
          }
        />

        <TestimonialsSection />

        <p className="max-w-3xl mx-auto px-4 pb-10 text-center text-xs text-muted-foreground font-sans">
          Scores are an automated estimate based on your public listing and are meant as a starting point. Hawaii Vacation Homes is not affiliated with Airbnb.
        </p>
      </main>

      <Footer />
    </div>
  );
};

const Results = ({ result, onCta }: { result: AnalysisResult; onCta: () => void }) => {
  const low = result.categories.filter((c) => c.score !== null && c.score < NEEDS_HELP_BELOW);
  return (
    <section id="results" className="section-padding pt-12">
      <div className="max-w-4xl mx-auto px-4 font-sans">
        {/* Summary card */}
        <div className="bg-card border border-border rounded-2xl p-6 md:p-8 flex flex-col md:flex-row gap-6 items-center mb-8">
          {result.listing.thumbnail && (
            <img
              src={result.listing.thumbnail}
              alt=""
              className="w-full md:w-48 h-40 md:h-32 object-cover rounded-xl"
              referrerPolicy="no-referrer"
            />
          )}
          <div className="flex-1 text-center md:text-left">
            {result.listing.title && <p className="text-sm text-muted-foreground mb-1">{result.listing.title}</p>}
            <h2 className="text-2xl md:text-3xl font-serif font-semibold text-foreground mb-2">
              Your listing scored{" "}
              <span className={gradeTone(result.overall)}>{result.overall}</span>
              <span className="text-muted-foreground text-xl"> / 100</span>
            </h2>
            {result.summary && <p className="text-foreground/80">{result.summary}</p>}
          </div>
        </div>

        {result.bestFeatures.length > 0 && (
          <div className="mb-8">
            <p className="text-sm font-medium text-foreground mb-2">What guests would book your home for</p>
            <div className="flex flex-wrap gap-2">
              {result.bestFeatures.map((f) => (
                <span key={f} className="rounded-full bg-accent text-accent-foreground px-3 py-1 text-sm">{f}</span>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4">
          {result.categories.map((c) => (
            <CategoryCard key={c.key} c={c} />
          ))}
        </div>

        <div className="mt-10 text-center">
          <p className="text-lg text-foreground mb-4">
            {low.length > 0
              ? `${low.length === 1 ? "One area is" : `${low.length} areas are`} holding your listing back. We can fix ${low.length === 1 ? "it" : "them"} for you.`
              : "Your listing is in good shape. A free review from our team can still find more bookings."}
          </p>
          <Button size="lg" className="font-sans font-medium" onClick={onCta}>
            Get My Free Listing Review
          </Button>
        </div>
      </div>
    </section>
  );
};

const CategoryCard = ({ c }: { c: CategoryResult }) => {
  const help = HVH_HELP[c.key];
  const needsHelp = c.score !== null && c.score < NEEDS_HELP_BELOW;
  return (
    <div className="bg-card border border-border rounded-2xl p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-4 mb-2">
        <h3 className="text-lg font-semibold text-foreground">{c.label}</h3>
        <p className={`font-semibold ${gradeTone(c.score)}`}>
          {c.score === null ? "Not scored" : `${c.score} · ${c.grade}`}
        </p>
      </div>
      {c.score !== null && (
        <div className="h-2 rounded-full bg-muted mb-3 overflow-hidden">
          <div className={`h-full rounded-full ${barTone(c.score)}`} style={{ width: `${c.score}%` }} />
        </div>
      )}
      <p className="text-foreground/80 mb-3">{c.verdict}</p>

      {(c.strengths.length > 0 || c.fixes.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          {c.strengths.length > 0 && (
            <ul className="space-y-1.5">
              {c.strengths.map((s) => (
                <li key={s} className="flex gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          )}
          {c.fixes.length > 0 && (
            <ul className="space-y-1.5">
              {c.fixes.map((s) => (
                <li key={s} className="flex gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {needsHelp && (
        <div className="mt-4 rounded-xl bg-accent/60 p-4 text-sm">
          <p className="font-semibold text-accent-foreground flex items-center gap-2 mb-1">
            <Wrench className="w-4 h-4" />
            How we'd fix this: {help.heading}
          </p>
          <p className="text-accent-foreground/90">{help.body}</p>
        </div>
      )}
    </div>
  );
};

export default ListingAnalyzerPage;
