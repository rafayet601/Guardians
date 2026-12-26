const { releaseErrors } = require('../../scripts/release-config.cjs');
const configured = {
  EAS_PROJECT_ID: '11111111-1111-4111-8111-111111111111',
  EXPO_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_test_only',
  EXPO_PUBLIC_SUPPORT_URL: 'https://guardians.org/support',
  EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY: 'maps-key',
};
test('production configuration rejects placeholders and missing business contact', () => {
  expect(releaseErrors({})).not.toHaveLength(0);
  expect(releaseErrors({ ...configured, EXPO_PUBLIC_SUPPORT_URL: '' })).toContain(
    'Set EXPO_PUBLIC_SUPPORT_URL for the production environment.',
  );
});
test('production rejects the browser smoke-test backend and key', () => {
  expect(
    releaseErrors(
      {
        ...configured,
        EXPO_PUBLIC_SUPABASE_URL: 'https://release-test.supabase.co',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'release-test-public-anon-key',
      },
      'web',
    ),
  ).toEqual([
    'Set EXPO_PUBLIC_SUPABASE_URL for the production environment.',
    'Set EXPO_PUBLIC_SUPABASE_ANON_KEY for the production environment.',
  ]);
});
test('web builds do not need native Maps keys', () => {
  expect(releaseErrors({ ...configured, EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY: '' }, 'web')).toEqual(
    [],
  );
  expect(
    releaseErrors({ ...configured, EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY: '' }, 'android'),
  ).not.toHaveLength(0);
});
test('release configuration accepts legacy anon keys and rejects privileged or malformed keys', () => {
  const jwt = (role: string) =>
    `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.test`;
  expect(
    releaseErrors({ ...configured, EXPO_PUBLIC_SUPABASE_ANON_KEY: jwt('anon') }, 'web'),
  ).toEqual([]);
  for (const key of [jwt('service_role'), jwt('authenticated'), 'sb_secret_test_only', 'invalid']) {
    const errors = releaseErrors({ ...configured, EXPO_PUBLIC_SUPABASE_ANON_KEY: key }, 'web');
    expect(errors).toContain(
      'EXPO_PUBLIC_SUPABASE_ANON_KEY must be a publishable key or legacy anon JWT.',
    );
    expect(errors.join('\n')).not.toContain(key);
  }
});
test('release configuration rejects credentials embedded in public URLs', () => {
  for (const name of ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPPORT_URL']) {
    expect(
      releaseErrors({ ...configured, [name]: 'https://user:secret@guardians.test' }, 'web'),
    ).toContain(`${name} must be an HTTPS URL without embedded credentials.`);
  }
});
test('iOS can release with Apple Maps without an Android key', () => {
  expect(releaseErrors({ ...configured, EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY: '' }, 'ios')).toEqual(
    [],
  );
});
test('web release export stops before Metro when production settings are missing', () => {
  const { spawnSync } = require('node:child_process');
  const { mkdtempSync, rmSync } = require('node:fs');
  const { tmpdir } = require('node:os');
  const { join, resolve } = require('node:path');
  const cwd = mkdtempSync(join(tmpdir(), 'guardians-release-'));
  try {
    const env = { ...process.env };
    for (const key of Object.keys(configured)) delete env[key];
    const result = spawnSync(process.execPath, [resolve('scripts/export-release-web.cjs')], {
      cwd,
      env,
      encoding: 'utf8',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Set EXPO_PUBLIC_SUPPORT_URL');
    expect(result.stderr).not.toContain('GOOGLE_MAPS_ANDROID');
    expect(result.stdout).not.toContain('Starting Metro');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
test('release configuration rejects nonproduction URLs and incomplete diagnostics', () => {
  for (const url of [
    'http://guardians.org',
    'https://localhost',
    'https://guardians.test',
    'https://user:password@guardians.org',
  ]) {
    expect(releaseErrors({ ...configured, EXPO_PUBLIC_SUPPORT_URL: url }, 'ios')).not.toEqual([]);
  }
  expect(releaseErrors(configured, 'unknown')).not.toEqual([]);
  expect(
    releaseErrors({ ...configured, EXPO_PUBLIC_SENTRY_DSN: 'https://sentry.io/dsn' }, 'ios'),
  ).not.toEqual([]);
  expect(releaseErrors(configured, 'ios')).toEqual([]);
});
test('the patched query-string dependency decodes malformed inputs safely', () => {
  const qs = require('query-string');
  expect(qs.parse('cat=lost%20cat').cat).toBe('lost cat');
  expect(typeof qs.parse(`cat=${'%FF'.repeat(10000)}`).cat).toBe('string');
  expect(qs.stringify({ cat: 'lost cat' })).toBe('cat=lost%20cat');
});

test('a web release only permits a pause or the approved 30-day retention setting', () => {
  for (const days of ['0', '7', '29', '31', ' 30']) {
    expect(
      releaseErrors({ ...configured, EXPO_PUBLIC_SCREENING_RETENTION_DAYS: days }, 'web'),
    ).not.toEqual([]);
  }
  for (const days of ['', '30']) {
    expect(
      releaseErrors({ ...configured, EXPO_PUBLIC_SCREENING_RETENTION_DAYS: days }, 'web'),
    ).toEqual([]);
  }
});

test('the browser artifact must contain the expected configuration and no private or fixture files', () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
  const { tmpdir } = require('node:os');
  const { join } = require('node:path');
  const { verifyWebExport } = require('../../scripts/verify-web-export.cjs');
  const out = mkdtempSync(join(tmpdir(), 'guardians-bundle-check-'));
  const entry = '/_expo/static/js/web/entry-hash.js';
  const env = { ...configured, SUPABASE_SERVICE_ROLE_KEY: 'sensitive-fixture-never-print' };
  const validate = () => verifyWebExport(out, env);
  try {
    mkdirSync(join(out, '_expo/static/js/web'), { recursive: true });
    writeFileSync(join(out, 'index.html'), `<script src="${entry}" defer></script>`);
    expect(validate).toThrow('Missing web entry');
    writeFileSync(join(out, entry), '');
    expect(validate).toThrow('EXPO_PUBLIC_SUPABASE_URL');
    writeFileSync(join(out, entry), JSON.stringify(configured));
    expect(validate()).toBe(entry);
    const other = join(out, 'chunk.js');
    writeFileSync(other, 'https://release-test.supabase.co');
    expect(validate).toThrow('Test or privileged');
    writeFileSync(other, env.SUPABASE_SERVICE_ROLE_KEY);
    expect(validate).toThrow('Privileged configuration detected');
    writeFileSync(other, '');
    writeFileSync(join(out, 'chunk.js.map'), '');
    expect(validate).toThrow('source maps');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
