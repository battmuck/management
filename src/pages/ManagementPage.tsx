import { useEffect } from "react";
import { Phone, CheckCircle, Star } from "lucide-react";
import { SALES_PHONE, SALES_PHONE_TEL } from "@/config/contact";
import heroImage from "@/assets/hero-maui.jpg";
import mattJulia from "@/assets/Matt-Julia.jpg";
import imgLivingRoom from "@/assets/P207-living-room.jpg";
import imgDrone from "@/assets/Maalaea-Kai-Drone.jpg";
import imgBedroom from "@/assets/Maalaea-Kai-Bedroom.jpg";
import logoHorizontal from "@/assets/logo-horizontal.png";
import { Button } from "@/components/ui/button";
import EarningsCalculator from "@/components/EarningsCalculator";
import TestimonialsSection from "@/components/TestimonialsSection";
import GuestReviewsSection from "@/components/GuestReviewsSection";
import ContactFormSection from "@/components/ContactFormSection";
import OwnerLeadForm from "@/components/OwnerLeadForm";
import Footer from "@/components/Footer";

const FORM_ID = "RhDA78jWo8HwM8qSO3kN";
const FORM_NAME = "Property Management - General";

const stats = [
  { value: "4.95★", label: "Average Rating" },
  { value: "24%", label: "Above Market Revenue" },
  { value: "1 in 3", label: "Owners With 2+ Homes" },
  { value: "900+", label: "5-Star Reviews" },
];

const approaches = [
  {
    title: "Transparent pricing",
    description: "Clear, upfront pricing with no hidden fees. You always know what you pay and why.",
  },
  {
    title: "Dynamic pricing",
    description: "Daily market analysis keeps your rate right for every season and booking window.",
  },
  {
    title: "Boutique service",
    description: "Hands-on, personal care from a small team. Your home is never just a number.",
  },
  {
    title: "Asset protection",
    description: "We're on Maui every day, so small issues get caught early, before they cost you.",
  },
];

/** Dividers between the 4 pillars: 1 column on phones, 2 on tablets, 4 on desktop. */
const PILLAR_BORDERS = [
  "",
  "border-t sm:border-t-0 sm:border-l sm:pl-7",
  "border-t lg:border-t-0 lg:border-l lg:pl-7",
  "border-t sm:border-l sm:pl-7 lg:border-t-0",
];

const promises = [
  "You talk to us directly, not a call center",
  "Transparent pricing with no hidden fees",
  "About 80% of new owners come by referral",
];

const services = [
  {
    title: "Guest Experience",
    description:
      "We ensure your guests have a seamless 5-star experience from booking to check-out.",
    bullets: [
      "Rapid Guest Communication",
      "24/7 Message Monitoring",
      "Detailed House Manuals",
      "24/7 Emergency Local Contact",
    ],
    image: "living-room",
  },
  {
    title: "Property Care",
    description:
      "We take care of your physical asset as if it were our own luxury home.",
    bullets: [
      "Professional Cleaning Coordination",
      "Routine Maintenance & Repairs",
      "Preventative Maintenance Schedule",
      "Periodic Deep Cleanings",
    ],
    image: "bedroom",
  },
  {
    title: "Marketing & Revenue",
    description:
      "We maximize your property's visibility and earnings across all channels.",
    bullets: [
      "Professional Photography Included",
      "Multi-Channel Distribution",
      "SEO-Optimized Listings",
      "Dynamic Daily Pricing",
      "Targeted Email & Social Marketing",
    ],
    image: "drone",
  },
];

const ManagementPage = () => {
  useEffect(() => {
    document.title =
      "Maui Vacation Rental Property Management | Hawaii Vacation Homes";
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        "Hawaii Vacation Homes offers full-service vacation rental management in Maui. We maximize owner revenue with expert Airbnb management, guest services, and local support. Get a free revenue estimate."
      );
    }
  }, []);

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="min-h-screen bg-background">
      {/* ── Header ── */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-8">
          <a href="https://hawaiivacationhomes.com">
            <img
              src={logoHorizontal}
              alt="Hawaii Vacation Homes"
              className="h-10 md:h-12 shrink-0"
            />
          </a>

          <div className="flex items-center gap-4">
            {/* Nav — desktop only */}
            <nav className="hidden lg:flex items-center gap-7 mr-2">
              {[
                { label: "Why Choose Us", id: "benefits" },
                { label: "Calculate Earnings", id: "earnings-calculator" },
                { label: "Owner Reviews", id: "owner-reviews" },
              ].map((link) => (
                <button
                  key={link.label}
                  onClick={() => scrollTo(link.id)}
                  className="text-sm font-sans font-medium text-foreground/70 hover:text-foreground transition-colors cursor-pointer"
                >
                  {link.label}
                </button>
              ))}
            </nav>
            <a
              href={SALES_PHONE_TEL}
              className="hidden md:flex items-center gap-2 text-sm font-sans font-semibold text-foreground hover:text-primary transition-colors"
            >
              <Phone className="w-4 h-4" />
              {SALES_PHONE}
            </a>
            {/* Tap to call, mobile only */}
            <a
              href={SALES_PHONE_TEL}
              aria-label={`Call ${SALES_PHONE}`}
              className="md:hidden flex h-10 w-10 items-center justify-center rounded-md border border-border text-primary"
            >
              <Phone className="w-4 h-4" />
            </a>
            <Button
              size="sm"
              className="font-sans font-medium"
              onClick={() => scrollTo("contact-form")}
            >
              <span className="sm:hidden">Free Estimate</span>
              <span className="hidden sm:inline">Get Free Estimate</span>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero ── */}
        <section
          id="hero"
          className="relative min-h-screen flex flex-col justify-center lg:flex-row lg:items-center pt-24 md:pt-28 lg:pb-52"
        >
          {/* Background */}
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: `url(${heroImage})` }}
          >
            {/* Darker behind the text, lighter on the right so the photo shows */}
            <div className="absolute inset-0 bg-foreground/75 lg:bg-transparent lg:bg-gradient-to-r lg:from-foreground/85 lg:via-foreground/55 lg:to-foreground/25" />
          </div>

          {/* Content */}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <div className="grid lg:grid-cols-2 gap-8 lg:gap-12 items-center">
              {/* Left — text */}
              <div className="text-center lg:text-left">
                <p className="text-primary-foreground font-sans text-base md:text-lg font-medium tracking-wide uppercase mb-4 animate-fade-in">
                  Maui Vacation Rental Management
                </p>
                <h1
                  className="text-4xl md:text-5xl lg:text-6xl font-serif font-semibold text-primary-foreground mb-6 leading-tight animate-fade-in"
                  style={{ animationDelay: "0.1s" }}
                >
                  Expert Vacation Rental Management in Maui.{" "}
                  <span className="text-[hsl(173_45%_72%)] drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
                    More Revenue, Zero Stress
                  </span>
                </h1>
                <p
                  className="text-lg md:text-xl text-primary-foreground/85 font-sans font-light max-w-xl mx-auto lg:mx-0 mb-6 lg:mb-8 animate-fade-in"
                  style={{ animationDelay: "0.2s" }}
                >
                  A local Maui team that handles your listing, guests and upkeep, so your home earns more and you manage nothing.
                </p>
                {/* Proof chips, mobile only: the stats bar sits below the form there */}
                <div className="lg:hidden flex flex-wrap justify-center gap-2 animate-fade-in" style={{ animationDelay: "0.25s" }}>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1.5 text-xs font-sans font-medium text-primary-foreground">
                    <Star className="h-3.5 w-3.5 fill-[hsl(43_90%_55%)] text-[hsl(43_90%_55%)]" />
                    4.95 average rating
                  </span>
                  <span className="inline-flex items-center rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1.5 text-xs font-sans font-medium text-primary-foreground">
                    24% above Maui market
                  </span>
                </div>
              </div>

              {/* Right — form */}
              <div
                className="bg-background rounded-xl p-5 md:p-7 shadow-2xl animate-fade-in"
                style={{ animationDelay: "0.2s" }}
              >
                <h2 className="text-2xl md:text-3xl font-serif font-semibold text-foreground mb-1">
                  Free Revenue Estimate
                </h2>
                <p className="text-muted-foreground font-sans text-sm md:text-base mb-0">
                  See what your Maui rental could earn with us. Takes 30 seconds.
                </p>
                <div className="mt-4"><OwnerLeadForm formId={FORM_ID} formName={FORM_NAME} /></div>
              </div>

            </div>
          </div>

          {/* Stats bar */}
          <div className="relative z-10 mt-10 lg:mt-0 lg:absolute lg:bottom-0 lg:left-0 lg:right-0 bg-foreground">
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
                    <p className="text-xs font-sans uppercase tracking-widest text-primary mt-2">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Overview ── */}
        <section className="section-padding bg-background">
          <div className="container-narrow mx-auto">
            <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
              {/* Left — text */}
              <div>
                <p className="text-xs font-sans font-semibold uppercase tracking-[0.2em] text-primary mb-4">
                  Local team. Real people.
                </p>
                <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif font-semibold text-foreground mb-6 leading-tight">
                  Your Trusted Partner For Maui Property Management
                </h2>
                <p className="text-base md:text-lg text-muted-foreground font-sans leading-relaxed mb-6">
                  Owning a vacation rental on Maui should feel rewarding, not overwhelming. We're on-island every day, caring for your home with the same pride as our own.
                </p>
                <ul className="space-y-3 mb-8">
                  {promises.map((p) => (
                    <li key={p} className="flex items-center gap-3 text-base font-sans text-foreground">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                      {p}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
                  <Button
                    size="lg"
                    onClick={() => scrollTo("contact-form")}
                    className="font-sans font-semibold tracking-widest text-sm uppercase rounded-full px-10 py-6"
                  >
                    Get a Free Revenue Estimate
                  </Button>
                  <a
                    href={SALES_PHONE_TEL}
                    className="text-sm font-sans font-semibold text-foreground underline underline-offset-4 hover:text-primary text-center sm:text-left"
                  >
                    or call {SALES_PHONE}
                  </a>
                </div>
              </div>

              {/* Right — image */}
              <div className="relative">
                <div
                  className="w-full h-[420px] md:h-[520px] bg-cover bg-top rounded-2xl shadow-xl"
                  style={{ backgroundImage: `url(${mattJulia})` }}
                />
                {/* Floating accent */}
                <div className="absolute -bottom-4 -left-4 w-24 h-24 rounded-2xl bg-primary/15 -z-10" />
                <div className="absolute -top-4 -right-4 w-16 h-16 rounded-full bg-primary/10 -z-10" />
              </div>
            </div>
          </div>
        </section>

        {/* ── Our Approach ── */}
        <section id="benefits" className="section-padding bg-background">
          <div className="container-narrow mx-auto">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 lg:gap-16 mb-10 lg:mb-14">
              <div>
                <p className="text-xs font-sans font-semibold uppercase tracking-[0.2em] text-primary mb-3">
                  Our Approach
                </p>
                <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif font-semibold text-foreground leading-tight">
                  A Boutique Standard of Care
                </h2>
              </div>
              <p className="text-base md:text-lg text-muted-foreground font-sans leading-relaxed lg:max-w-sm">
                High-end hospitality plus data-driven pricing, for owners who want their home cared for and earning.
              </p>
            </div>
            <ol className="grid sm:grid-cols-2 lg:grid-cols-4 border-t border-border">
              {approaches.map((item, i) => (
                <li
                  key={item.title}
                  className={`border-border pt-7 pb-6 sm:pr-7 ${PILLAR_BORDERS[i]}`}
                >
                  <p className="text-[15px] font-serif font-semibold text-primary mb-2.5">
                    {String(i + 1).padStart(2, "0")}
                  </p>
                  <h3 className="text-[22px] leading-7 font-serif font-semibold text-foreground mb-2.5">
                    {item.title}
                  </h3>
                  <p className="text-muted-foreground font-sans text-[15px] leading-6">
                    {item.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Full-Service Management ── */}
        <section className="section-padding bg-card">
          <div className="container-narrow mx-auto">
            <div className="text-center mb-12">
              <p className="text-sm font-sans font-semibold uppercase tracking-widest text-primary mb-3">
                What We Do
              </p>
              <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif font-semibold text-foreground mb-4">
                Full-Service Management
              </h2>
              <p className="text-lg md:text-xl text-muted-foreground font-sans max-w-2xl mx-auto leading-relaxed">
                We handle every detail from high-end marketing to late-night
                emergencies, so you can enjoy passive income without the
                operational stress.
              </p>
            </div>
            <div className="grid md:grid-cols-3 gap-8">
              {services.map((service) => {
                const imgSrc =
                  service.image === "living-room" ? imgLivingRoom
                  : service.image === "bedroom" ? imgBedroom
                  : imgDrone;
                return (
                <div
                  key={service.title}
                  className="bg-background rounded-xl overflow-hidden border border-border shadow-sm"
                >
                  <div
                    className="h-48 bg-cover bg-center"
                    style={{ backgroundImage: `url(${imgSrc})` }}
                  />
                  <div className="p-6">
                    <h3 className="text-xl font-serif font-semibold text-foreground mb-2">
                      {service.title}
                    </h3>
                    <p className="text-muted-foreground font-sans text-sm mb-4 leading-relaxed">
                      {service.description}
                    </p>
                    <ul className="space-y-2">
                      {service.bullets.map((b) => (
                        <li
                          key={b}
                          className="flex items-center gap-2 text-sm font-sans text-foreground/80"
                        >
                          <CheckCircle className="w-4 h-4 text-primary shrink-0" />
                          {b}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );})}
            </div>

            {/* CTA below services */}
            <div className="text-center mt-12">
              <Button
                size="lg"
                className="font-sans font-semibold px-10"
                onClick={() => scrollTo("contact-form")}
              >
                Get My Free Estimate →
              </Button>
            </div>
          </div>
        </section>

        <EarningsCalculator />
        <TestimonialsSection />
        <GuestReviewsSection />
        <ContactFormSection />
      </main>

      <Footer />
    </div>
  );
};

export default ManagementPage;
