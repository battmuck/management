import { useCallback, useEffect, useRef, useState } from "react";
import { Phone } from "lucide-react";
import heroImage from "@/assets/hero-maui.jpg";
import logoHorizontal from "@/assets/logo-horizontal.png";
import { Button } from "@/components/ui/button";
import EarningsCalculator from "@/components/EarningsCalculator";
import ContactFormSection from "@/components/ContactFormSection";
import TestimonialsSection from "@/components/TestimonialsSection";
import Footer from "@/components/Footer";
import { SALES_PHONE, SALES_PHONE_TEL } from "@/config/contact";

/**
 * Landing page for the "compare what you could earn" ads.
 * The calculator is the first thing people see, with results showing as soon
 * as they move the slider (no form in the way). The form for a custom revenue
 * estimate comes right after it.
 *
 * FORM_ID: this uses the general management form for now. To track these
 * leads separately in LeadConnector, create a short "Compare - Custom Revenue
 * Estimate" form there and put its id here.
 */
const FORM_ID = "RhDA78jWo8HwM8qSO3kN";
const FORM_NAME = "Property Management - General";
const FORM_SECTION_ID = "estimate-form";

const stats = [
  { value: "4.95★", label: "Average Rating" },
  { value: "24%", label: "Above Market Revenue" },
  { value: "1 in 3", label: "Owners With 2+ Homes" },
  { value: "900+", label: "5-Star Reviews" },
];

const fmt = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

const ComparePage = () => {
  const [revenue, setRevenue] = useState<number | null>(null);
  const startingRevenue = useRef<number | null>(null);

  useEffect(() => {
    document.title = "See What Your Maui Rental Could Earn | Hawaii Vacation Homes";
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        "Compare what your Maui vacation rental earns now with what it could earn with Hawaii Vacation Homes, then get a free custom revenue estimate for your property."
      );
    }
  }, []);

  const handleRevenue = useCallback((n: number) => {
    if (startingRevenue.current === null) startingRevenue.current = n;
    setRevenue(n);
  }, []);

  // Only echo the figure back once they've moved the slider off its default.
  const touched = revenue !== null && revenue !== startingRevenue.current;

  const scrollToForm = () =>
    document.getElementById(FORM_SECTION_ID)?.scrollIntoView({ behavior: "smooth" });

  const subheading =
    touched
      ? `You entered ${fmt(revenue)} a year in bookings. The calculator uses market averages, so tell us about your place and we'll send a free revenue estimate built for your property.`
      : "The calculator uses market averages. Tell us about your place and we'll send a free revenue estimate built for your property.";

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
            <Button size="sm" className="font-sans font-medium" onClick={scrollToForm}>
              Get My Custom Estimate
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero: short, so the calculator sits near the top ── */}
        <section className="relative pt-28 md:pt-32 pb-10 md:pb-12">
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: `url(${heroImage})` }}
          >
            <div className="absolute inset-0 bg-foreground/65" />
          </div>
          <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 text-center">
            <p className="text-primary-foreground font-sans text-sm md:text-base font-medium tracking-wide uppercase mb-3">
              For Maui Vacation Rental Owners
            </p>
            <h1 className="text-3xl md:text-5xl font-serif font-semibold text-primary-foreground mb-4 leading-tight">
              See How Much More Your Maui Rental Could Earn
            </h1>
            <p className="text-base md:text-lg text-primary-foreground/85 font-sans font-light">
              Slide in your yearly bookings and pick the fees your manager charges. Your comparison updates as you go, no email needed.
            </p>
          </div>
        </section>

        {/* ── Calculator, results visible right away ── */}
        <EarningsCalculator
          hideHeading
          ctaHref={`#${FORM_SECTION_ID}`}
          ctaLabel="Get My Custom Estimate"
          onRevenueChange={handleRevenue}
        />

        {/* ── Short form for the custom estimate ── */}
        <ContactFormSection
          formId={FORM_ID}
          formName={FORM_NAME}
          sectionId={FORM_SECTION_ID}
          heading="Get a Custom Revenue Estimate for Your Property"
          subheading={subheading}
        />

        {/* ── Proof ── */}
        <section className="bg-foreground">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
              {stats.map((stat, i) => (
                <div
                  key={stat.label}
                  className={`px-4 ${i < stats.length - 1 ? "md:border-r md:border-primary-foreground/10" : ""}`}
                >
                  <p className="text-4xl md:text-5xl font-serif font-bold text-primary-foreground leading-none">
                    {stat.value}
                  </p>
                  <p className="text-xs font-sans uppercase tracking-widest text-primary mt-2">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <TestimonialsSection />
      </main>

      <Footer />
    </div>
  );
};

export default ComparePage;
