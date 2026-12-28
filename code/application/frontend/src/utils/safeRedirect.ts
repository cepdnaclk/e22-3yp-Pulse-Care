import { ROLE_DEFINITIONS } from '@/constants/roles';
import type { UserRole } from '@/types';

/**
 * Validates a post-login redirect path so authentication flows never redirect to
 * external origins, login loops, or another role's protected area.
 */
export function resolveSafePostLoginRedirect(candidate: unknown, role: UserRole): string {
  const fallback = ROLE_DEFINITIONS[role].homePath;
  if (typeof candidate !== 'string') return fallback;

  const trimmed = candidate.trim();
  // Must be a relative internal path (reject protocol-relative `//evil.com` or full URLs).
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }

  // Only allow paths inside the authenticated role's own protected dashboard prefix.
  const allowedPrefix = fallback;
  if (trimmed === allowedPrefix || trimmed.startsWith(`${allowedPrefix}/`)) {
    return trimmed;
  }

  return fallback;
}
