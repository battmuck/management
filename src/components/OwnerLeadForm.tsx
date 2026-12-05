import { FormEvent, useRef, useState } from "react";
import { CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitLead, type LeadFormValues } from "@/lib/submitLead";

const empty: LeadFormValues = {
  firstName: "", lastName: "", phone: "", email: "", message: "", smsConsent: false, website: "",
};

const inputClass =
  "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

type Props = { formId: string; formName: string };

const OwnerLeadForm = ({ formId, formName }: Props) => {
  const [values, setValues] = useState<LeadFormValues>(empty);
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
      await submitLead({ values, formId, formName, elapsedMs: Date.now() - shownAt.current });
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
          We got your request. Check your email, and we will follow up within 24 hours.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 text-left" noValidate={false}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-sans font-medium text-foreground">
          First Name *
          <input className={`${inputClass} mt-1`} required autoComplete="given-name" placeholder="First Name"
            value={values.firstName} onChange={(e) => set("firstName", e.target.value)} />
        </label>
        <label className="block text-sm font-sans font-medium text-foreground">
          Last Name *
          <input className={`${inputClass} mt-1`} required autoComplete="family-name" placeholder="Last Name"
            value={values.lastName} onChange={(e) => set("lastName", e.target.value)} />
        </label>
      </div>
      <label className="block text-sm font-sans font-medium text-foreground">
        Phone *
        <input className={`${inputClass} mt-1`} required type="tel" autoComplete="tel" placeholder="Phone"
          value={values.phone} onChange={(e) => set("phone", e.target.value)} />
      </label>
      <label className="block text-sm font-sans font-medium text-foreground">
        Email *
        <input className={`${inputClass} mt-1`} required type="email" autoComplete="email" placeholder="Email"
          value={values.email} onChange={(e) => set("email", e.target.value)} />
      </label>
      <label className="block text-sm font-sans font-medium text-foreground">
        Message
        <textarea className={`${inputClass} mt-1 min-h-[100px]`} placeholder="Share more about your inquiry here"
          value={values.message} onChange={(e) => set("message", e.target.value)} />
      </label>

      {/* Honeypot: hidden from people, filled by bots. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", height: 0, overflow: "hidden" }}>
        <label>Website
          <input tabIndex={-1} autoComplete="off" value={values.website} onChange={(e) => set("website", e.target.value)} />
        </label>
      </div>

      <label className="flex items-start gap-3 text-xs font-sans text-muted-foreground leading-relaxed">
        <input type="checkbox" className="mt-1" checked={values.smsConsent}
          onChange={(e) => set("smsConsent", e.target.checked)} />
        <span>
          I agree to receive text messages from Hawaii Equity Management LLC at the phone number provided about my
          revenue estimate, property management services, and related follow-up. Message frequency varies. Msg &amp;
          data rates may apply. Reply STOP to opt out, HELP for help. See our{" "}
          <a className="underline" href="https://hawaiivacationhomes.com/privacy-policy/" target="_blank" rel="noreferrer">Privacy Policy</a> and{" "}
          <a className="underline" href="https://hawaiivacationhomes.com/terms-and-conditions/" target="_blank" rel="noreferrer">Terms &amp; Conditions</a>.
        </span>
      </label>

      {error && <p className="text-sm text-destructive font-sans" role="alert">{error}</p>}

      <Button type="submit" size="lg" className="w-full" disabled={status === "sending"}>
        {status === "sending" ? "Sending..." : "Send Message"}
      </Button>
    </form>
  );
};

export default OwnerLeadForm;
