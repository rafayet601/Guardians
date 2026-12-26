// Check the files we are about to publish. Error messages never contain key values.
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { releaseErrors } = require('./release-config.cjs');

function verifyWebExport(root, env) {
  const errors = releaseErrors(env, 'web');
  if (errors.length) throw new Error(errors.join('\n'));
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map((item) => join(item.parentPath, item.name));
  if (files.some((file) => /(?:^|[\\/])\.env(?:\.|$)|\.(?:map|pem|p8|key|p12)$/i.test(file))) {
    throw new Error('Remove private files and source maps from the web export.');
  }
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const entry = html.match(/<script\b[^>]*\bsrc="(\/_expo\/static\/js\/web\/[\w.-]+\.js)"/)?.[1];
  if (!entry || !files.includes(join(root, entry))) throw new Error('Missing web entry script.');
  const scripts = files
    .filter((file) => file.endsWith('.js'))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  for (const name of [
    'EXPO_PUBLIC_SUPABASE_URL',
    'EXPO_PUBLIC_SUPABASE_ANON_KEY',
    'EXPO_PUBLIC_SUPPORT_URL',
  ]) {
    if (!scripts.includes(env[name]))
      throw new Error('Web bundle does not contain the configured ' + name);
  }
  if (
    /release-test\.supabase\.co|release-test-public-anon-key|sb_secret_[\w-]{12,}|sk-ant-[\w-]{12,}/.test(
      scripts + html,
    )
  )
    throw new Error('Test or privileged credentials detected in the public export.');
  for (const key of [
    'SUPABASE_SERVICE_ROLE_KEY',
    'SENTRY_AUTH_TOKEN',
    'EXPO_TOKEN',
    'SCREENING_RETENTION_SECRET',
  ]) {
    if (env[key] && (scripts.includes(env[key]) || html.includes(env[key]))) {
      throw new Error('Privileged configuration detected in the public export.');
    }
  }
  return entry;
}

module.exports = { verifyWebExport };
