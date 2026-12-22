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

test.each([undefined, '', ' ', '-1', '07', '7.0', '14', '30 days'])(
  'release pauses ID intake without a supported cleanup period (%s)',
  (days) => {
    const settings = releaseSettings(days);
    expect(settings.SCREENING_SUBMISSIONS_ENABLED).toBe(false);
    expect(settings.SCREENING_POLICY.join(' ')).toContain('renewals are paused');
    expect(settings.SCREENING_ID_RETENTION).not.toContain('scheduled cleanup');
  },
);

test.each(['0', '7', '30'])('consent and policy disclose the configured period (%s)', (days) => {
  const settings = releaseSettings(days);
  expect(settings.SCREENING_SUBMISSIONS_ENABLED).toBe(true);
  expect(settings.SCREENING_POLICY.join(' ')).not.toContain('paused');
  expect(settings.SCREENING_POLICY.join(' ')).toContain(settings.SCREENING_ID_RETENTION);
  expect(settings.SCREENING_ID_RETENTION).toContain(
    days === '0' ? 'cleanup after approval' : `${days} days after approval`,
  );
});
