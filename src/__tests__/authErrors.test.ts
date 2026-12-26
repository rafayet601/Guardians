import { authErrorMessage } from '@/lib/authErrors';

test.each([
  [{ code: 'invalid_credentials' }, 'email or password'],
  [{ code: 'email_not_confirmed' }, 'Confirm your email'],
  [{ code: 'weak_password' }, 'stronger password'],
  [{ code: 'same_password' }, 'not used before'],
  [{ status: 429 }, 'Wait a few minutes'],
  [{ name: 'AuthRetryableFetchError' }, 'Check your connection'],
  [{ code: 'recovery_session_changed' }, 'Request another reset link'],
  [{ code: 'unknown' }, 'fallback'],
])('auth screens show useful guidance without leaking service messages (%p)', (data, expected) => {
  const message = authErrorMessage({ ...data, message: 'sensitive details' }, 'fallback');
  expect(message).toContain(expected);
  expect(message).not.toContain('sensitive');
});
