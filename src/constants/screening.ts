// Set the public value only after verifying the matching server cleanup job.
// Only the owner-approved 30-day policy permits new submissions in release builds.
export const SCREENING_RETENTION_DAYS =
  process.env.EXPO_PUBLIC_SCREENING_RETENTION_DAYS === '30' ? 30 : null;
export const SCREENING_SUBMISSIONS_ENABLED = __DEV__ || SCREENING_RETENTION_DAYS !== null;

export const SCREENING_ID_RETENTION =
  SCREENING_RETENTION_DAYS === null
    ? 'We keep ID photos while your account is active. Clearance expiry does not delete them.'
    : 'We delete ID photos at the first scheduled cleanup 30 days after approval or rejection. Photos in a reopened review stay on file until 30 days after the new decision.';

// The static legal site and the installed app use identical disclosure text.
export const SCREENING_POLICY = [
  (SCREENING_SUBMISSIONS_ENABLED
    ? ''
    : 'New screening applications and renewals are paused in the public app. Existing applicants can check their status. ') +
    'Screening requires at least one government ID photo, legal name, birth date, phone, address, housing and household details, pet history and consent. Applicants may also provide veterinary references. Supabase stores the records and private documents for authorized moderators to review identity and adoption suitability. Other users can check clearance but cannot read screening details. We do not send ID photos to cat-photo AI services.',
  `Clearance lasts 12 months. ${SCREENING_ID_RETENTION} We keep screening answers and decisions while your account is active. Deleting your account removes screening records and any remaining ID photos from active systems. Backup retention is described below.`,
];
