# Guardians — Privacy Policy

_Last updated: 2026-12-22_

Guardians ("we", "us", the "app") helps a community rescue feral and lost cats by
letting people report sightings on a map, claim and complete rescues, and place
cats in adoptive homes. This policy explains what we collect, why, and who we
share it with.

## What we collect

- **Account data** — your email/auth identifier, username, and profile details.
- **Location** — the location of a sighting you report, and (if you opt in to
  urgent-help notifications) a coarsened "home area" used to notify you about
  nearby urgent sightings. The reporter and assigned Guardian can see the precise
  sighting location. Other users see an approximate location.
- **Photos** — images you upload for a sighting or your profile.
- **Content you write** — report titles/descriptions, rescue updates, comments.
- **Usage/diagnostic data** — in-app product events and (optionally) crash
  reports, used to operate and improve the app.

## How we use it

We use your data to run the core service (map, rescues, adoptions, gamification),
to send the notifications you opt into, to keep the community safe (moderation and
abuse prevention), and to understand and improve how the app is used.

## Who we share it with (sub-processors)

We share limited data with service providers that process it only on our behalf:

| Processor                  | Data shared                                 | Purpose                                                        |
| -------------------------- | ------------------------------------------- | -------------------------------------------------------------- |
| Supabase                   | Account, location, photos, content, usage   | Hosting: database, authentication, file storage                |
| Expo                       | Device push token                           | Delivering push notifications                                  |
| Google Maps                | Approximate viewport / sighting coordinates | Rendering the map                                              |
| Sentry (optional)          | Crash diagnostics                           | Error reporting                                                |
| **Anthropic (Claude API)** | **Cat photos and report text you submit**   | **AI features (photo-to-report autofill, content moderation)** |

### AI features and Anthropic

Some features use AI. When you use them, the relevant **cat photos and report
text** are sent to **Anthropic's Claude API** to generate suggestions (for
example, autofilling a report's color, marks, and description from a photo) and to
help screen content for safety. This processing happens **server-side only** —
the AI never runs on your device and no AI key is stored in the app.

Provider retention depends on their applicable terms and our account configuration;
we do not promise zero retention. Avoid including people, private documents or
unnecessary personal information in uploads. Suggestions need your review;
automated moderation may temporarily hide flagged content for human review.
AI cannot diagnose or replace a veterinarian.

Voyage AI processes photos and text for embeddings used in matching and rescue
guidance. On web, OpenStreetMap receives tile requests and IP addresses to render
the map. Native map providers are Google Maps or Apple Maps.

## Adoption screening

New screening applications and renewals are paused in the public app. Existing
applicants can check their status. Screening requires at least one government ID
photo, legal name, birth date, phone, address, housing and household details,
pet history and consent. Applicants may also provide veterinary references.
Supabase stores the records and private documents for authorized moderators to
review identity and adoption suitability. Other users can check clearance but
cannot read screening details. We do not send ID photos to cat-photo AI services.

Clearance lasts 12 months. We keep ID photos while your account is active.
Clearance expiry does not delete them. We keep screening answers and decisions
while your account is active. Deleting your account removes screening records and
any remaining ID photos from active systems. Backup retention is described below.

## Your choices and rights

You can delete your account from within the app, which permanently removes your
profile, authored reports, comments, uploads, rewards and linked usage records from active systems. Other users’ rescue records may remain without your account association. You can opt out of urgent-help notifications at any
time. You may contact us to exercise applicable data rights.

## Retention

Unless a shorter period is stated above, we keep your data while your account is active. When you delete your
account, authored records are removed from active systems (see above). Backups and service providers may retain data under their applicable retention policies.

## Contact

Questions, support, and deletion requests: **rafayetq@gmail.com**. See
[account deletion instructions](/delete-account); no sign-in is required.
