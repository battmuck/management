# Lead tracking

## How a form submission becomes a Lead

1. A visitor submits a LeadConnector form embedded on the site.
2. The form's iframe posts a message to the page with the contact's fields.
3. A listener turns that message into a `ghl_form_submit` dataLayer event.
4. In GTM (GTM-WTH7C3NZ), the Meta Lead tag, the GA4 `generate_lead` tag and the Google Ads conversion all fire on `ghl_form_submit`.

## What was broken

GTM's own listener (a custom HTML tag) only pushes `ghl_form_submit` when the message contains `full_address`, `customer_id`, `full_name` and `email`. None of our forms ask for an address, so step 3 never happened and no Leads were recorded.

## What the site does now

`src/lib/leadTracking.ts` adds a second listener in the app:

- It only accepts messages from LeadConnector's own domains.
- It pushes `ghl_form_submit` for submissions **without** `full_address`, and leaves the ones with it to GTM's listener, so nothing counts twice.
- It ignores repeats of the same submission within 10 seconds.
- It adds `form_id` and a unique `event_id` to the event, for filtering in GTM and for a later Conversions API setup.
- The agent referral form pushes `ghl_partner_form_submit` instead, so agent sign-ups don't count as owner Leads. Add other non-owner forms to `NON_OWNER_FORM_IDS`.

## Testing

1. Open GTM Preview on a page with a form and add `?debug_leads=1` to the URL.
2. Submit a test lead.
3. The browser console shows the form's message and the event pushed. GTM Preview should show `ghl_form_submit` with the Meta Lead tag fired.
4. In Meta Events Manager, Test Events should show a Lead from the site.

If the console shows the message but no push, paste the message into an issue: the form may send its fields in a shape this listener doesn't recognise yet.

## Recommended GTM changes (optional, done in GTM)

- Loosen the custom HTML listener so it no longer requires `full_address`, or pause it and let the site listener handle every form. If you loosen it, the site listener should be changed to stop skipping messages without `full_address`.
- Pass `{{DLV - event_id}}` as the Event ID on the Meta Lead tag, so a future Conversions API event can be deduplicated.
- Turn on advanced matching on the Meta pixel tags to improve match rates.
