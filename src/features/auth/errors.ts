/**
 * Maps Supabase Auth error codes to messages safe to show users.
 * Unknown codes fall back to a generic message; the raw error is reported
 * server-side instead of being shown.
 */
const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match an account.',
  email_not_confirmed: 'Confirm your email address first. Check your inbox for the link.',
  user_already_exists: 'An account with that email already exists. Try logging in.',
  email_exists: 'An account with that email already exists. Try logging in.',
  weak_password: 'That password is too weak. Try a longer one.',
  same_password: 'Your new password must be different from the old one.',
  over_request_rate_limit: 'Too many attempts. Wait a minute and try again.',
  over_email_send_rate_limit: 'Too many emails sent. Wait a few minutes and try again.',
  signup_disabled: 'Sign-ups are currently closed.',
  session_not_found: 'Your session has expired. Request a new link.',
  otp_expired: 'That link has expired. Request a new one.',
}

export const GENERIC_AUTH_ERROR = 'Something went wrong. Please try again.'

export function authErrorMessage(code: string | undefined): string | null {
  return (code && MESSAGES[code]) || null
}
