# Native owner lead form

Replaces the GoHighLevel iframe on the owner forms (General, MyPerfectStays, Vacasa). The agent referral form still uses the iframe.

Flow: form -> `POST /api/lead` -> (1) GHL contact upsert + tags, (2) Meta Conversions API `Lead`. The browser then fires the pixel `Lead` and a `ghl_form_submit` dataLayer event with the same `event_id`, so Meta dedupes and GA4 / Google Ads keep firing.

## Vercel environment variables
- `GHL_API_TOKEN`: GHL private integration token. Scopes: contacts read/write (includes tags and notes) and opportunities read/write. Without the opportunities scopes the lead and alert still go through, but the Owner Sales opportunity is not created (logged as `lead: could not create or reopen`).
- `GHL_LOCATION_ID`: `j5qPlUlSwSqb3WAIqKx8`.
- `META_PIXEL_ID`: `1274460218113655`.
- `META_CAPI_ACCESS_TOKEN`: Conversions API token for that pixel.
- `META_TEST_EVENT_CODE` (optional): set only while testing, remove after.
- `SLACK_LEAD_FALLBACK_URL`: Slack incoming webhook for #sales-and-owners. If the GHL save fails, the whole lead is posted there and the visitor still sees success. Without it, a GHL failure shows the visitor the call-us error.

## Existing contacts
One `POST /contacts/upsert` call: GHL matches by email or phone with the location's own duplicate settings, so contacts already in GHL (the remarketing audience) are updated, never duplicated. The latest submission updates name, phone and the message field (an empty message box leaves the old message). Workflow re-triggers are capped per email and per contact. The `sms consent` tag is only added to contacts the form creates; an existing contact's consent is never changed by the form.

## GHL workflows
The API creates contacts, so "Form Submitted" triggers no longer fire for these forms. On each submission the route:

1. Upserts the contact (as above).
2. Reads the contact's notes. If an inquiry note with the same property or message was added in the last 12 hours (a double click or a retry), it adds a "repeat: no new alert sent" note and stops: no opportunity change, no tags, no Slack, no email, no Meta Lead.
3. Otherwise adds a "Website inquiry (form name)" note with the message, so every inquiry is kept even though the message field is overwritten.
4. Adds `owner lead` (and `sms consent` for new contacts that ticked the box), then removes and re-adds `inbound-inquiry`.
5. Creates a task for Josh ("Call new owner inquiry: name", due now) through the GHL tasks API. The workflow's own task step failed with "Not found", so the task is made here.
6. Responds to the visitor, then settles the Owner Sales opportunity in the background (Vercel `waitUntil`). When `owner lead` is new to the contact, the old "Owner Lead > Create Opportunity in Pipeline" workflow makes the opportunity itself, unassigned, and touches it again about a second later. So the route waits 6 seconds and then calls `POST /opportunities/upsert` with Josh as the owner. Upsert matches by contact and pipeline in GHL's database; the search endpoint lags a few seconds behind new opportunities. If the workflow made none, the upsert creates one and the route sets it to New Lead, open, $700. When the contact already had `owner lead` (outreach imports, returning leads), the route searches instead: an open opportunity keeps its stage and gets Josh only if nobody has it, a won one is left alone, a lost or abandoned one is reopened at New Lead, and with none one is created at New Lead.

Only the "Inbound Owner Inquiry > Slack + Josh Task + Confirmation" workflow listens to `inbound-inquiry`: Slack alert in #sales-and-owners and the confirmation email. The old per-form tags (`lead-form-general`, `lead-form-myperfectstays`, `lead-form-vacasa`) are no longer added, and their old Slack and email workflows are paused. If notes, the task or the opportunity step fail, the alert still goes out. Turn off the GHL "Meta CAPI Lead Event" workflow so Meta isn't sent two server Leads.

## GTM
Give the Meta Lead tag `{{DLV - event_id}}` as its Event ID, or pause it, so a browser Lead from GTM is not counted next to the one from the page.
