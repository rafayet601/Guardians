// SDK 57 Router response-header format, also read by EAS static deployments.
module.exports = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // Metro emits an external script. The web app needs no third-party script
  // or framing, including on the account recovery routes.
  'Content-Security-Policy':
    "script-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
  'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=()',
};
