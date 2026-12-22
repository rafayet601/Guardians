// Set the public value only after verifying the matching server cleanup job.
// Explicit zero means the next run. An unset or malformed value must fail closed.
const configured = process.env.EXPO_PUBLIC_SCREENING_RETENTION_DAYS;
export const SCREENING_RETENTION_DAYS =
  configured === '0' || configured === '7' || configured === '30' ? Number(configured) : null;
export const SCREENING_SUBMISSIONS_ENABLED = __DEV__ || SCREENING_RETENTION_DAYS !== null;

export const SCREENING_ID_RETENTION =
  SCREENING_RETENTION_DAYS === null
    ? 'We keep ID photos while your account is active. Clearance expiry does not delete them.'
    : SCREENING_RETENTION_DAYS === 0
      ? 'We delete ID photos during the first scheduled cleanup after approval or rejection.'
      : `We delete ID photos during the first scheduled cleanup at least ${SCREENING_RETENTION_DAYS} days after approval or rejection.`;

// The static legal site and the installed app use identical disclosure text.
export const SCREENING_POLICY = [
  (SCREENING_SUBMISSIONS_ENABLED
    ? ''
    : 'New screening applications and renewals are paused in the public app. Existing applicants can check their status. ') +
    'Screening requires at least one government ID photo, legal name, birth date, phone, address, housing and household details, pet history and consent. Applicants may also provide veterinary references. Supabase stores the records and private documents for authorized moderators to review identity and adoption suitability. Other users can check clearance but cannot read screening details. We do not send ID photos to cat-photo AI services.',
  `Clearance lasts 12 months. ${SCREENING_ID_RETENTION} We keep screening answers and decisions while your account is active. Deleting your account removes screening records and any remaining ID photos from active systems. Backup retention is described below.`,
];
