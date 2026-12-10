import { useEffect } from "react";
import OwnerLeadForm from "@/components/OwnerLeadForm";
import { OWNER_FORM_IDS } from "@/lib/formIds";
import { CompetitorConfig } from "@/config/competitors";
import q409Image from "@/assets/MAD_7285.JPG";
import { SALES_PHONE, SALES_PHONE_TEL } from "@/config/contact";

const NEXT_STEPS = [
  { title: "Tell us about your home", text: "A 30-second form. No documents needed." },
  { title: "Hear from our team within 1 business day", text: "We'll call to learn about your property and goals." },
  { title: "Get your revenue estimate", text: "After the call, we'll share a custom estimate for your home." },
];

const DEFAULT_FORM_ID   = "RhDA78jWo8HwM8qSO3kN";
const DEFAULT_FORM_NAME = "Property Management - General";

interface ContactFormSectionProps {
  competitor?: CompetitorConfig;
  formId?: string;
  formName?: string;
  heading?: string;
  subheading?: string;
  sectionId?: string;
}

const ContactFormSection = ({ competitor, formId: formIdProp, formName: formNameProp, heading, subheading, sectionId }: ContactFormSectionProps) => {
  const formId   = formIdProp   || competitor?.formId   || DEFAULT_FORM_ID;
  const formName = formNameProp || competitor?.formName || DEFAULT_FORM_NAME;

  const isOwnerForm = OWNER_FORM_IDS.has(formId);

  useEffect(() => {
    if (isOwnerForm) return;
    if (!document.querySelector('script[src="https://link.msgsndr.com/js/form_embed.js"]')) {
      const script = document.createElement("script");
      script.src = "https://link.msgsndr.com/js/form_embed.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, [isOwnerForm]);

  return (
    <section id={sectionId || "contact-form"} className="section-padding bg-background">
      <div className="container-narrow mx-auto">
        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
          <div className="grid lg:grid-cols-2">

            {isOwnerForm ? (
              /* Left: what happens after the form */
              <div className="flex flex-col justify-between gap-10 bg-foreground p-8 md:p-12 lg:p-14">
                <div>
                  <p className="text-xs font-sans font-semibold uppercase tracking-[0.2em] text-[hsl(173_45%_72%)] mb-4">
                    Free, no obligation
                  </p>
                  <h2 className="text-3xl md:text-4xl lg:text-[44px] lg:leading-[50px] font-serif font-semibold text-primary-foreground leading-tight">
                    {heading || "Ready to maximize your rental income?"}
                  </h2>
                </div>
                <ol className="space-y-6">
                  {NEXT_STEPS.map((step, i) => (
                    <li key={step.title} className="flex items-start gap-4">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[hsl(173_45%_72%)] font-serif font-semibold text-[hsl(173_45%_72%)]">
                        {i + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[17px] leading-[26px] font-sans font-semibold text-primary-foreground">{step.title}</span>
                        <span className="block text-[15px] leading-[22px] font-sans text-primary-foreground/75">{step.text}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="text-[15px] font-sans text-primary-foreground/80">
                  Prefer to talk now? Call{" "}
                  <a href={SALES_PHONE_TEL} className="font-bold text-primary-foreground underline-offset-4 hover:underline">{SALES_PHONE}</a>
                </p>
              </div>
            ) : (
              /* Left: image */
              <div
                className="hidden lg:block bg-cover bg-center min-h-[500px]"
                style={{ backgroundImage: `url(${q409Image})` }}
              />
            )}

            {/* Right — form */}
            <div className={isOwnerForm ? "px-6 py-8 md:p-12" : "px-8 md:px-12 pt-8 pb-4 md:pt-10 md:pb-4"}>
              {isOwnerForm ? (
                <>
                  <h3 className="text-2xl md:text-[28px] font-serif font-semibold text-foreground mb-1 leading-tight">
                    Get your free estimate
                  </h3>
                  <p className="text-base text-muted-foreground font-sans leading-relaxed">
                    {subheading || "We'll show you what your Maui home could earn with us."}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="text-3xl md:text-4xl font-serif font-semibold text-foreground mb-2 leading-tight">
                    {heading || "Ready to Maximize Your Rental Income?"}
                  </h2>
                  <p className="text-base text-muted-foreground font-sans leading-relaxed">
                    {subheading || "Get a free, no-obligation property evaluation. We'll show you exactly how much more your Maui property could be earning."}
                  </p>
                </>
              )}

              {isOwnerForm ? (
                <div className="mt-6"><OwnerLeadForm formId={formId} formName={formName} /></div>
              ) : (
              <iframe
                src={`https://api.leadconnectorhq.com/widget/form/${formId}`}
                style={{ width: "100%", height: "100%", border: "none", borderRadius: "3px", marginTop: "-40px", marginBottom: "-24px" }}
                id={`bottom-inline-${formId}`}
                data-layout="{'id':'INLINE'}"
                data-trigger-type="alwaysShow"
                data-trigger-value=""
                data-activation-type="alwaysActivated"
                data-activation-value=""
                data-deactivation-type="neverDeactivate"
                data-deactivation-value=""
                data-form-name={formName}
                data-height="593"
                data-layout-iframe-id={`bottom-inline-${formId}`}
                data-form-id={formId}
                title={formName}
                scrolling="no"
              />
              )}
            </div>

          </div>
        </div>
      </div>
    </section>
  );
};

export default ContactFormSection;