function releaseSettings(days?: string) {
  const env = { ...process.env };
  if (days === undefined) delete env.EXPO_PUBLIC_SCREENING_RETENTION_DAYS;
  else env.EXPO_PUBLIC_SCREENING_RETENTION_DAYS = days;
  jest.replaceProperty(process, 'env', env);
  jest.replaceProperty(globalThis as typeof globalThis & { __DEV__: boolean }, '__DEV__', false);
  let settings!: typeof import('@/constants/screening');
  jest.isolateModules(() => {
    settings = jest.requireActual('@/constants/screening');
  });
  return settings;
}

afterEach(() => {
  jest.restoreAllMocks();
});

test.each([undefined, '', ' ', '-1', '0', '7', '07', '7.0', '14', '29', '30 days', '31'])(
  'release pauses ID intake without a supported cleanup period (%s)',
  (days) => {
    const settings = releaseSettings(days);
    expect(settings.SCREENING_SUBMISSIONS_ENABLED).toBe(false);
    expect(settings.SCREENING_POLICY.join(' ')).toContain('renewals are paused');
    expect(settings.SCREENING_ID_RETENTION).not.toContain('scheduled cleanup');
  },
);

test('the release discloses the approved 30-day period separately from clearance validity', () => {
  const settings = releaseSettings('30');
  expect(settings.SCREENING_SUBMISSIONS_ENABLED).toBe(true);
  const policy = settings.SCREENING_POLICY.join(' ');
  expect(policy).not.toContain('paused');
  expect(policy).toContain('Clearance lasts 12 months');
  expect(policy).toContain(settings.SCREENING_ID_RETENTION);
  expect(settings.SCREENING_ID_RETENTION).toContain('30 days after approval or rejection');
});
