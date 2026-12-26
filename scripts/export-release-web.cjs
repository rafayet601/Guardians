// Validate the same environment Metro will use before producing a release bundle.
const { load } = require('@expo/env');
const { spawnSync } = require('node:child_process');
const { releaseErrors } = require('./release-config.cjs');
const { mkdirSync, writeFileSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const headers = require('./web-headers.cjs');
const { constants } = require('./read-web-constants.cjs');
const { verifyWebExport } = require('./verify-web-export.cjs');

process.env.NODE_ENV = 'production';
load(process.cwd(), { silent: true });
const errors = releaseErrors(process.env, 'web');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  const result = spawnSync(
    process.execPath,
    [require.resolve('expo/bin/cli'), 'export', '--platform', 'web', '--clear'],
    {
      stdio: 'inherit',
      env: { ...process.env, GUARDIANS_RELEASE_CHECK: '1', EAS_BUILD_PLATFORM: 'web' },
    },
  );
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
  if (result.status === 0) {
    // Keep help available on a slow or interrupted first load. Expo mounts the
    // app into #root, replacing this fallback once the bundle has executed.
    const index = join('dist', 'index.html');
    const support = new URL(process.env.EXPO_PUBLIC_SUPPORT_URL).href
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;');
    const { supportEmail, supportMailto } = constants('src/constants/support.ts');
    const { colors } = constants('src/theme/index.ts');
    const html = readFileSync(index, 'utf8')
      .replace(
        '<title>Guardians</title>',
        '<title>Guardians</title><meta name="description" content="Report cats in need, coordinate rescues, and follow their progress with your local community.">',
      )
      .replace(/<noscript>[\s\S]*?<\/noscript>/, '')
      .replace(
        '<div id="root"></div>',
        `<div id="root"><main style="margin:auto;color:${colors.text};padding:24px;font:18px/1.5 system-ui,sans-serif;text-align:center">
<h1>Guardians</h1><p>Opening your community rescue app…</p>
<noscript><p>Turn on JavaScript to use Guardians.</p></noscript>
<p>If the app does not open, check your connection and reload.</p>
<p><a href="${support}">Support</a> · <a href="${supportMailto()}">${supportEmail}</a> · <a href="${supportMailto(true)}">Request account deletion</a></p></main></div>`,
      );
    writeFileSync(index, html);
    verifyWebExport('dist', process.env);
    // Single-page exports do not emit Router's static routes manifest. EAS
    // Hosting reads this exact SDK manifest; _headers alone is not supported.
    mkdirSync(join('dist', '_expo'), { recursive: true });
    writeFileSync(
      join('dist', '_expo', '.routes.json'),
      JSON.stringify({ headers, redirects: [] }),
    );
  }
}
