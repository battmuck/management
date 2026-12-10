import { useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, Pause, Play, Quote, Star } from "lucide-react";
import { cn } from "@/lib/utils";

const ROTATE_MS = 8000;

const testimonials = [
  {
    quote: "Matt has been an absolute game-changer in managing my short-term rentals over the past five years. His attention to detail, responsiveness, and commitment to guest satisfaction have kept my properties running smoothly and consistently profitable. He handles everything from bookings to maintenance with ease, giving me total peace of mind. I couldn't ask for a more reliable and knowledgeable property manager. Highly recommend Matt to anyone looking for top-tier STR management!",
    author: "Brandon Turner",
    property: "Owner, Best-Selling Real Estate Author with Over 1M+ Copies Sold, and the Past Host of BiggerPockets Podcast",
    rating: 5,
  },
  {
    quote: "Matt is naturally gifted at hospitality, guest services and customer support in particular, in such a way that I could never be. He is an incredible human being to boot!",
    author: "Terry Chen",
    property: "Owner",
    rating: 5,
  },
  {
    quote: "[Matt] always goes above and beyond my expectations for taking care of my vacation rental property. I never need to get involved. When I have questions for him, he’s quick to respond with clear answers. I highly recommend him.",
    author: "Charlotte C.",
    property: "Property Owner",
    rating: 5,
  },
];

const controlClass =
  "flex h-11 w-11 items-center justify-center rounded-full text-primary-foreground transition-colors hover:bg-primary-foreground/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground";

const TestimonialsSection = () => {
  const [viewportRef, embla] = useEmblaCarousel({ loop: true, align: "center" });
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(
    () => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  // Temporary holds: reading with the mouse, keyboard focus, or mid-swipe.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!embla) return;
    const onSelect = () => setSelected(embla.selectedScrollSnap());
    const onDown = () => setDragging(true);
    const onUp = () => setDragging(false);
    onSelect();
    embla.on("select", onSelect).on("reInit", onSelect).on("pointerDown", onDown).on("pointerUp", onUp);
    return () => {
      embla.off("select", onSelect).off("reInit", onSelect).off("pointerDown", onDown).off("pointerUp", onUp);
    };
  }, [embla]);

  const held = hovered || focused || dragging;

  // Restarts on every slide change, so a manual move gets a full interval.
  useEffect(() => {
    if (!embla || !playing || held) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) embla.scrollNext();
    }, ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [embla, playing, held, selected]);

  const goTo = useCallback((index: number) => embla?.scrollTo(index), [embla]);

  return (
    <section id="owner-reviews" className="section-padding bg-primary text-primary-foreground scroll-mt-20">
      <div className="container-narrow mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif font-semibold text-primary-foreground mb-4">
            What Owners Are Saying
          </h2>
          <p className="text-lg md:text-xl text-primary-foreground/85 font-sans max-w-2xl mx-auto leading-relaxed">
            Real stories from property owners we're proud to work with.
          </p>
        </div>

        <div
          role="region"
          aria-roledescription="carousel"
          aria-label="Owner testimonials"
          onFocus={(e) => setFocused((e.target as HTMLElement).matches(":focus-visible"))}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") embla?.scrollPrev();
            if (e.key === "ArrowRight") embla?.scrollNext();
          }}
        >
          <div
            ref={viewportRef}
            className="-mx-4 overflow-hidden md:-mx-8 lg:mx-0 cursor-grab active:cursor-grabbing"
            onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
            onPointerLeave={() => setHovered(false)}
          >
            <div className="flex touch-pan-y">
              {testimonials.map((testimonial, index) => (
                <div
                  key={testimonial.author}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${index + 1} of ${testimonials.length}`}
                  aria-hidden={index !== selected}
                  className={cn(
                    "relative mx-1.5 flex min-w-0 flex-[0_0_calc(100%-3.5rem)] flex-col rounded-lg bg-background p-6 transition-opacity duration-500 md:mx-3 md:flex-[0_0_min(48rem,80%)] md:p-10",
                    index !== selected && "opacity-45",
                  )}
                >
                  <Quote className="absolute top-4 right-4 w-8 h-8 text-primary/20" />

                  <div className="flex gap-1 mb-4" aria-label={`${testimonial.rating} out of 5 stars`}>
                    {[...Array(testimonial.rating)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-primary text-primary" />
                    ))}
                  </div>

                  <p className="my-auto text-foreground font-sans text-base md:text-lg leading-relaxed py-2 italic">
                    "{testimonial.quote}"
                  </p>

                  <div className="border-t border-border pt-4 mt-4">
                    <p className="font-sans font-semibold text-foreground text-base">
                      {testimonial.author}
                    </p>
                    <p className="font-sans text-sm text-muted-foreground">
                      {testimonial.property}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 flex items-center justify-center gap-2 md:gap-4">
            <button type="button" className={cn(controlClass, "border border-primary-foreground/60")} onClick={() => embla?.scrollPrev()} aria-label="Previous testimonial">
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center">
              {testimonials.map((testimonial, index) => (
                <button
                  key={testimonial.author}
                  type="button"
                  onClick={() => goTo(index)}
                  aria-label={`Show testimonial from ${testimonial.author}`}
                  aria-current={index === selected}
                  className="group flex h-11 items-center px-1.5 focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      "block h-2 rounded-full transition-all group-focus-visible:ring-2 group-focus-visible:ring-primary-foreground group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-primary",
                      index === selected ? "w-7 bg-primary-foreground" : "w-2 bg-primary-foreground/45",
                    )}
                  />
                </button>
              ))}
            </div>

            <button type="button" className={cn(controlClass, "border border-primary-foreground/60")} onClick={() => embla?.scrollNext()} aria-label="Next testimonial">
              <ChevronRight className="h-5 w-5" />
            </button>

            <button type="button" className={controlClass} onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause rotation" : "Start rotation"}>
              {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default TestimonialsSection;
