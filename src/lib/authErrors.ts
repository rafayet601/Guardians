/** Never render backend details, account identifiers or URLs from an auth error. */
export function authErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== 'object') return fallback;
  const { code, status, name } = error as { code?: unknown; status?: unknown; name?: unknown };
  if (
    status === 429 ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit'
  ) {
    return 'Too many requests. Wait a few minutes and try again.';
  }
  if (name === 'AuthRetryableFetchError' || name === 'TypeError' || status === 0) {
    return 'Could not reach Guardians. Check your connection and try again.';
  }
  switch (code) {
    case 'invalid_credentials':
      return 'The email or password is incorrect. Try again or reset your password.';
    case 'email_not_confirmed':
      return 'Confirm your email before signing in. You can request a new link below.';
    case 'user_already_exists':
    case 'email_exists':
      return 'Could not create this account. If you already registered, sign in or reset your password.';
    case 'weak_password':
      return 'Choose a stronger password with a mix of letters, numbers and symbols.';
    case 'same_password':
      return 'Choose a password you have not used before.';
    case 'signup_disabled':
      return 'Registration is temporarily unavailable. Please try again later.';
    case 'reauthentication_needed':
    case 'session_not_found':
    case 'session_expired':
    case 'recovery_session_changed':
      return 'This reset session is no longer active. Request another reset link.';
    default:
      return fallback;
  }
}
