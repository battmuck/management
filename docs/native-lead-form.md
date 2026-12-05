# Native owner lead form

Replaces the GoHighLevel iframe on the owner forms (General, MyPerfectStays, Vacasa). The agent referral form still uses the iframe.

Flow: form -> `POST /api/lead` -> (1) GHL contact upsert + tags, (2) Meta Conversions API `Lead`. The browser then fires the pixel `Lead` and a `ghl_form_submit` dataLayer event with the same `event_id`, so Meta dedupes and GA4 / Google Ads keep firing.

## Vercel environment variables
- `GHL_API_TOKEN`: GHL private integration token (contacts read/write, tags).
- `GHL_LOCATION_ID`: `j5qPlUlSwSqb3WAIqKx8`.
- `META_PIXEL_ID`: `1274460218113655`.
- `META_CAPI_ACCESS_TOKEN`: Conversions API token for that pixel.
- `META_TEST_EVENT_CODE` (optional): set only while testing, remove after.

## GHL workflows
The API creates contacts, so "Form Submitted" triggers no longer fire for these forms. The route adds tag `owner lead` and re-adds a per-form tag on every submit (`lead-form-general`, `lead-form-myperfectstays`, `lead-form-vacasa`). The Slack alert and confirmation email workflows have "Tag added" triggers for these, next to their old form triggers. Turn off the GHL "Meta CAPI Lead Event" workflow so Meta isn't sent two server Leads.

## GTM
Give the Meta Lead tag `{{DLV - event_id}}` as its Event ID, or pause it, so a browser Lead from GTM is not counted next to the one from the page.
