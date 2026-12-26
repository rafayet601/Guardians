# Guardians web release

The public [Guardians site](https://guardians-cat-rescue.tnckv84yrp.chatgpt.site) runs the Expo single-page export on Sites. The manual GitHub workflow publishes to a separate Expo Hosting target. A GitHub merge alone does not change the public site.

## Build and acceptance

1. Start with the intended revision. Run `npm ci`, `npm run audit:production`, `npm run typecheck`, `npm run typecheck:test`, `npm run lint`, `npm run format:check`, `npm run test:ci`, and `npm run test:e2e`. Check database and Edge Function CI for the same revision. Browser fixtures use a simulated backend. Keep live credentials and customer data out of tests.
2. Load only the production public configuration for the web export. Use the existing project `tiqizsjxqfscwbhyvumk`, its publishable or legacy anonymous client key, EAS project ID and the public site’s `/support` URL. Keep `EXPO_PUBLIC_AI_ENABLED` and `EXPO_PUBLIC_RESCUE_TOUR` false. Leave `EXPO_PUBLIC_SCREENING_RETENTION_DAYS` unset until the approved 30-day server cleanup is deployed and verified. Never include a server key or deployment token.
3. Run `node scripts/check-auth-settings.mjs`. Verify email sign-up is enabled, confirmation is required, and only configured providers appear. Check production SMTP delivery and rate limits separately. Confirm the exact allowlisted HTTPS destinations on the public origin for `/confirm`, `/reset` and `/oauth-callback`. Preserve existing native redirect destinations. Complete a real registration and a recovery in the same browser that requested the email. Verify one-time links leave no credentials in browser history.
4. Run `npm run build:web:production`. The command checks release variables, exports a clean bundle, adds help while loading, verifies the entry script and checks for development settings or unexpected files. Confirm the exported privacy notice matches the active server configuration. Check the map with GPS denied and a manual pin, two-account rescue and retry, moderation, blocking, account switching and erasure of uploaded files in an isolated environment with consented accounts. Do not send fictitious alerts to live responders.

## Sites publication

Use the existing Sites project and retain its access settings. Record the current version and Git revision before updating. Replace the previous Sites checkout’s generated `export/` with the exact contents of `dist/`, including `_expo/.routes.json`. Never upload the entire Guardians repository. Run `node build.mjs` and `node verify.mjs` from the Sites checkout. Save and deploy that verified worker. It serves the same HTML at nested routes while keeping callback query strings intact. Missing assets must return 404.

On the deployed origin verify the main script against the exported bytes, all assets, response headers, sign-in, support, account deletion, terms, privacy, confirmation, recovery, and a direct report link before recruiting users. Review worker failures and Supabase logs without copying callback parameters, private coordinates, IDs or contact data. Assign moderation and support coverage. Verify backups and restore in isolation.

If a release breaks access, privacy or rescue coordination, restore the previously verified Sites version and repeat the live checks. A web rollback cannot reverse database changes or restore deleted files.
