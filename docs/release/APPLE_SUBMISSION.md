# Guardians for the App Store

**Release worksheet for iOS and iPadOS 1.0.0.** The listing copy below is ready
to review. Check the final binary, backend settings and partner practices before
publishing any declarations. A TestFlight upload and an App Store release are
separate steps.

## Listing copy

Suggested English (US) metadata for the rescue flow in this repository.

| Field            | Proposed value                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Name             | Guardians                                                                                                                        |
| Subtitle         | Community cat rescue                                                                                                             |
| Primary category | Lifestyle                                                                                                                        |
| Keywords         | kitten,feral,stray,sighting,neighborhood,volunteer,animal,pet,map,alert,help                                                     |
| Promotional text | Spot a cat that needs help? Share a sighting, see who can help nearby and follow the rescue through updates from your community. |

### Description

Guardians helps neighbors coordinate care for cats they find outdoors. Share
what you saw, find out who is helping and keep everyone following a report up
to date.

- Report a sighting. Place a pin on the map, add a photo and describe the cat.
- Find ways to help. Browse nearby reports and claim a rescue when you can take
  responsibility for coordinating it.
- Keep a shared record. Add updates as the situation changes. Release a claim if
  you need someone else to step in.
- Choose your alerts. Set an area and quiet hours for rescue notifications.
  Check the inbox for updates even when push notifications are off.

An account is required to coordinate rescues. Help depends on volunteers in
your area. For immediate danger or urgent veterinary care, contact local animal
services or a veterinarian. Avoid putting private addresses or personal contact
details in public posts.

### Fields to confirm in App Store Connect

- [ ] Select the Apple Developer team that provides the service. Verify active
      membership, contracts, App Store Connect permissions and ownership of the
      explicit App ID `com.guardians.app`. Check name availability. Reuse an
      existing record if present. For a new record, choose an internal SKU.
      Record the numeric Apple app ID separately from the EAS project UUID.
- [ ] Set the legal rights holder and year, content rights, price, territories
      with responders, support contact, review contact and any required trader
      disclosures. Confirm rights to the icon, images and map attribution.
- [ ] Complete the current age-rating questionnaire with user-generated content,
      comments, potential animal injury imagery and any advertising actually
      available. The [terms](../legal/terms.md) specify at least 13 or the local
      minimum, and the screening form requires 18. Check the resulting rating
      against those limits. Do not select the Kids category.
- [ ] Use the final public HTTPS origin with `/support` for Support URL and
      `/privacy` for Privacy Policy URL. Test those pages, `/terms` and
      `/delete-account` in a signed-out browser by loading each URL directly.
      Test an actual support request and keep the contact monitored. Omit the
      optional marketing URL if no public marketing page exists.
- [ ] Capture the final UI in portrait. One accepted pair is **1320 × 2868** for
      iPhone and **2064 × 2752** for 13-inch iPad. The app enables iPad support.
      Check current [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
      for the selected SDK. The existing README images lack the required sets.
      Show the map, a photo report, an active rescue, the inbox and alert
      settings. Use authorized example content in a test environment. Exclude
      private locations, IDs and real account details.

## Decisions before review

| Area             | Evidence needed                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Community safety | Demonstrate filtering of objectionable material before publication, reporting, blocking, timely human review and accessible support under guideline 1.2. [AI moderation](../../src/hooks/useAiModeration.ts) runs after posting, can fail silently and defaults off. Verify a working filter with launch settings. Assign coverage for the 24-hour response in the terms and test a full report-to-resolution cycle. |
| Screening        | [The form](../../app/adopt/screening.tsx) requires government ID. Verify the deletion job and the disclosure checks below. Review potential legal-entity requirements for sensitive information under guideline 5.1.1(ix).                                                                                                                                                                                           |
| AI and providers | Keep AI off unless the release shows which data goes to which provider and obtains explicit permission before sharing personal data, including automated uploads. Check server-side jobs and functions independently of the client flag. Verify SDK and provider retention practices under guideline 5.1.2(i).                                                                                                       |
| Sign-in          | Verify current Supabase provider settings. Email-only is the simplest launch option. If Google sign-in is enabled, ensure an equivalent privacy-preserving login under guideline 4.8, such as Sign in with Apple. Test account deletion and token revocation for enabled providers.                                                                                                                                  |
| Content          | Verify no fictional cats, sample brands, unfulfillable rewards or example links appear in the live feed, sponsored cards, profile or direct routes. Review the published terms against actual adoption screening, AI and rewards behavior.                                                                                                                                                                           |

### Screening and document retention

- [ ] Confirm the approved retention period and verify the scheduled job in
      staging and production. Exercise approval, rejection, pending review,
      replaced photos, abandoned uploads and account deletion with synthetic
      files. Prove the job deletes stored objects and leaves valid clearances
      intact. A 12-month clearance expiry alone does not delete documents.
- [ ] Only after verifying the deployed job, set
      `EXPO_PUBLIC_SCREENING_RETENTION_DAYS` to the matching value in the
      iOS and web build environments. Use the same value when running
      `npm run build:public-pages`. Allowed values are `0`, `7` and `30`.
      Zero means the first cleanup after a final decision. Other values specify
      the minimum number of days after the decision before cleanup.
- [ ] An unset or invalid value pauses new submissions in release clients.
      Users can check their status, and adopters with valid clearance can
      still request adoption. Verify server-side intake controls separately.
      The [client setting](../../src/constants/screening.ts) cannot activate
      cleanup or block submissions from older clients.
- [ ] Compare the submitted build's consent text with the [in-app policy](../../app/privacy.tsx),
      the published privacy URL and the actual schedule. The
      [standalone exporter](../../scripts/build-public-pages.cjs) renders the
      release-specific section over the [default policy](../legal/privacy-policy.md).

## App Privacy worksheet

Answer **Yes** to data collection. The app sends account data and rescue reports
to Supabase. Include optional features available to users and collection by SDKs
and partners. Select every applicable purpose. Treat account-bound records as
**linked to the user**. Check the final settings against
[Apple’s data type definitions](https://developer.apple.com/app-store/app-privacy-details/).

| Apple data type                                     | What to verify                                                                                                                                                                                                                   | Proposed purpose and linkage                                                                                                                        |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Email Address, Name                                 | Sign-in address, profile name and any screening name                                                                                                                                                                             | App Functionality, linked                                                                                                                           |
| User ID                                             | Auth UUID, username and account-linked analytics                                                                                                                                                                                 | App Functionality and Analytics, linked. Add Product Personalization when used to tailor content.                                                   |
| Precise Location                                    | Sighting coordinates and alert centers. [Migration 0043](../../supabase/migrations/0043_alert_preferences_inbox.sql) rounds the alert area to three decimal places, which meets Apple’s precise threshold.                       | App Functionality and Product Personalization for local alerts, linked                                                                              |
| Coarse Location                                     | Check whether approximate fixes or lower-resolution areas are separately collected or retained by the app or map provider.                                                                                                       | If collected, declare the actual purposes and linkage. Account-linked areas are linked.                                                             |
| Photos or Videos                                    | Sighting photos, avatars and screening ID images if enabled                                                                                                                                                                      | App Functionality, linked                                                                                                                           |
| Other User Content                                  | Reports, descriptions, updates, comments and any screening free text                                                                                                                                                             | App Functionality, linked                                                                                                                           |
| Customer Support                                    | Abuse reports and help requests retained by the operator                                                                                                                                                                         | App Functionality, linked where tied to the sender                                                                                                  |
| Device ID                                           | Expo push token associated with a registered device                                                                                                                                                                              | App Functionality, linked                                                                                                                           |
| Product Interaction                                 | Account and rescue activity, permission responses, claims, inbox reads and adoption events. [Telemetry](../../src/lib/observability.ts) uses the [authenticated event RPC](../../supabase/migrations/0018_analytics_events.sql). | App Functionality and Analytics, linked                                                                                                             |
| Phone Number, Physical Address                      | Applicant phone, address and veterinary reference details if screening is available                                                                                                                                              | App Functionality, linked to the application                                                                                                        |
| Other Data Types                                    | Date of birth, household details, eligibility decisions, attestations and any ID attributes outside the preceding types                                                                                                          | App Functionality, linked if screening is available                                                                                                 |
| Sensitive Info                                      | Check ID fields, attestations and any verification provider for sensitive categories, including biometrics. Avoid assuming a photo alone implies biometric processing.                                                           | Declare applicable types for App Functionality, linked if retained with the application                                                             |
| Crash Data, Performance Data, Other Diagnostic Data | With Sentry enabled, inspect actual crash reports and sampled traces, SDK identifiers, server logs and retention.                                                                                                                | App Functionality for reliability. Check linkage from actual payloads and partner settings. PII redaction alone cannot establish de-identification. |

**Tracking** — No cross-company advertising linkage or data brokerage was
identified in the reviewed client flow. Confirm this with each active partner
before selecting No. Review any sponsored placements, attribution, redemption
records, private messaging, location search history and SDK data practices for
additional disclosures. Verify privacy manifests and required-reason API entries
in the signed archive, including third-party SDKs. Revisit the answers when
enabling a feature or provider.

## Build, test and publish

1. Use the [existing EAS project](EXPO_DEPLOYMENT.md) and a clean, reviewed
   revision with current CI checks. Confirm the production environment, push
   credentials, signing certificate and provisioning profile. Verify the EAS
   build image meets [Apple’s upload minimums](https://developer.apple.com/news/upcoming-requirements/)
   for Xcode and the iOS SDK. [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/)
   specifies Xcode 26.4 or newer. Check the encryption declaration against the
   actual archive before answering export compliance.
2. Run the following from the repository root in an authenticated release
   workspace. Load production public variables securely for the local check.
   Keep the Sentry upload token in EAS secrets. Verify the checked-out commit,
   production channel and runtime fingerprint against the build record.

   ```sh
   npm ci
   npm run audit:production
   npm run eas -- whoami
   npm run eas -- project:info
   npm run release:check -- ios
   npm run eas -- build --platform ios --profile production
   ```

3. Check the production build record and Apple team. Replace `BUILD_ID` with
   that build’s EAS UUID. The empty iOS submit profile in [eas.json](../../eas.json)
   means the CLI may prompt for App Store Connect details. Keep credentials
   in the supported secure prompts or credential manager.

   ```sh
   npm run eas -- submit --platform ios --profile production --id BUILD_ID
   ```

4. Wait for processing in App Store Connect. Resolve compliance prompts,
   add TestFlight testers and verify installation. Exercise the exact candidate
   on iPhone and iPad. Check [confirmation and recovery links](OAUTH_READINESS.md),
   denied permissions, manual pin, photos, two-account claim and status updates,
   APNs delivery and cold launch, inbox with push denied, moderation, account
   switching and deletion of uploaded files. Test every enabled adoption path.
   Coordinate controlled test activity to avoid false public alerts.
5. Attach the tested build to the matching version. Enter metadata, screenshots,
   privacy answers and review access. Select manual release for a coordinated
   launch, add the version for review and submit it to App Review. Monitor
   messages and record the review outcome. After approval and final service
   checks, release the version in App Store Connect.
6. Confirm the public App Store URL opens in each intended territory and a
   fresh store install can sign in and use the production service. Record the
   link, version, build number, Git SHA, EAS build ID, review status, device
   results and support owner. Monitor crash reports, delivery failures and the
   moderation queue. For an incident, contain affected features and prepare
   a corrected build. Removing a listing leaves installed copies in use.

## App Review access

Provide a working, confirmed, non-admin review account in the private App Review
Information fields. Keep access available throughout review. Supply tested
instructions for any gated functionality, with a pre-cleared review account if
screening is active. Keep credentials out of Git. Use isolated review data that
cannot dispatch real responders. Verify the routes and add the actual test case
location and filtering procedure before using these notes.

> Sign in with the supplied account. From Home, select “I spotted a cat” to
> open the report form. You can position the map pin manually. Open a sighting
> from Map or Community to view its status and updates. On another user’s
> listing, scroll to “Report this listing” and “Block this user”. Open Profile,
> then Settings to manage rescue alerts, review blocked users or delete the
> account. Please test account deletion last.

References for the final review include the
[App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
and [version metadata requirements](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/).
