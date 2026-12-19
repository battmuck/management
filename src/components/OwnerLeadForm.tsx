import { FormEvent, useRef, useState } from "react";
import { CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitLead, type LeadFormValues } from "@/lib/submitLead";
import { RESPONSE_PROMISE } from "@/config/contact";

const empty: LeadFormValues = {
  firstName: "", lastName: "", phone: "", email: "", message: "", smsConsent: false, website: "",
};

const inputClass =
  "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

type Props = { formId: string; formName: string };

const OwnerLeadForm = ({ formId, formName }: Props) => {
  const [values, setValues] = useState<LeadFormValues>(empty);
  const [property, setProperty] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const shownAt = useRef(Date.now());

  const set = <K extends keyof LeadFormValues>(k: K, v: LeadFormValues[K]) =>
    setValues((prev) => ({ ...prev, [k]: v }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (status === "sending") return;
    setStatus("sending");
    setError("");
    try {
      // Property address or message goes into the existing GHL message field, so no GHL changes are needed.
      const message = property.trim();
      await submitLead({ values: { ...values, message }, formId, formName, elapsedMs: Date.now() - shownAt.current });
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStatus("idle");
    }
  };

  if (status === "done") {
    return (
      <div className="py-10 text-center" role="status">
        <CheckCircle className="mx-auto mb-3 h-10 w-10 text-primary" />
        <h3 className="text-2xl font-serif font-semibold text-foreground">Mahalo!</h3>
        <p className="mt-2 text-sm text-muted-foreground font-sans">
          We got your request. Our team will reach out within 1 business day.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 text-left" noValidate={false}>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <label className="block min-w-0 text-sm font-sans font-medium text-foreground">
          First Name *
          <input className={`${inputClass} mt-1`} required autoComplete="given-name" placeholder="First Name"
            value={values.firstName} onChange={(e) => set("firstName", e.target.value)} />
        </label>
        <label className="block min-w-0 text-sm font-sans font-medium text-foreground">
          Last Name *
          <input className={`${inputClass} mt-1`} required autoComplete="family-name" placeholder="Last Name"
            value={values.lastName} onChange={(e) => set("lastName", e.target.value)} />
        </label>
      </div>
      <label className="block text-sm font-sans font-medium text-foreground">
        Email *
        <input className={`${inputClass} mt-1`} required type="email" autoComplete="email" placeholder="Email"
          value={values.email} onChange={(e) => set("email", e.target.value)} />
      </label>
      <label className="block text-sm font-sans font-medium text-foreground">
        Phone *
        <input className={`${inputClass} mt-1`} required type="tel" autoComplete="tel" placeholder="Phone"
          value={values.phone} onChange={(e) => set("phone", e.target.value)} />
      </label>
      <label className="block text-sm font-sans font-medium text-foreground">
        Property Address or Message <span className="font-normal text-muted-foreground">(optional)</span>
        <textarea className={`${inputClass} mt-1 resize-none`} rows={2} maxLength={2000} autoComplete="off"
          placeholder="e.g. Kihei Kai Nani 131, or a question for our team"
          value={property} onChange={(e) => setProperty(e.target.value)} />
      </label>

      {/* Honeypot: hidden from people, filled by bots. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", height: 0, overflow: "hidden" }}>
        <label>Website
          <input tabIndex={-1} autoComplete="off" value={values.website} onChange={(e) => set("website", e.target.value)} />
        </label>
      </div>

      {/* Consent wording is kept word for word (SMS compliance). Only the styling is lighter. */}
      <label className="flex items-start gap-3 text-[11px] font-sans text-muted-foreground leading-snug">
        <input type="checkbox" className="mt-0.5 shrink-0" checked={values.smsConsent}
          onChange={(e) => set("smsConsent", e.target.checked)} />
        <span>
          I agree to receive promotional and informational text messages from Hawaii Equity Management LLC at the phone
          number provided about my revenue estimate, property management services, and related follow-up. Message
          frequency varies. Msg &amp; data rates may apply. Consent is not a condition of any purchase or service. Reply
          STOP to opt out, HELP for help. See our{" "}
          <a className="underline" href="https://hawaiivacationhomes.com/privacy-policy/" target="_blank" rel="noreferrer">Privacy Policy</a> and{" "}
          <a className="underline" href="https://hawaiivacationhomes.com/terms-and-conditions/" target="_blank" rel="noreferrer">Terms &amp; Conditions</a>.
        </span>
      </label>

      {error && <p className="text-sm text-destructive font-sans" role="alert">{error}</p>}

      <div>
        <Button type="submit" size="lg" className="w-full font-semibold" disabled={status === "sending"}>
          {status === "sending" ? "Sending..." : "Connect with Us"}
        </Button>
        <p className="mt-3 text-center text-xs font-sans text-muted-foreground">{RESPONSE_PROMISE}</p>
      </div>
    </form>
  );
};

export default OwnerLeadForm;
