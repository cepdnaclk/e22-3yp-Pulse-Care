import { z } from 'zod';
import { env } from '@/config/env';
import { USER_ROLES } from '@/constants/roles';
import { MOCK_USERS } from '@/mocks/users';
import { mockAuthService } from '@/services/auth/authService';
import type { PortalType, Session, UserRole } from '@/types';

/**
 * DEVELOPMENT-ONLY session persistence.
 *
 * Stores ONLY non-sensitive session metadata (`userId`, `role`, `portal`, `displayName`,
 * `isDevelopmentSession`) in `sessionStorage` (per browser tab). Passwords, NIC numbers,
 * clinical records, and real tokens are NEVER stored here.
 *
 * When development/mock auth is disabled, stored development sessions are ignored
 * and cannot be written.
 */
const STORAGE_KEY = 'pulse-care.dev-session';

const PORTALS: readonly [PortalType, ...PortalType[]] = ['patient', 'caregiver', 'doctor', 'admin'];

const ROLE_TO_PORTAL: Record<UserRole, PortalType> = {
  patient: 'patient',
  caregiver: 'caregiver',
  doctor: 'doctor',
  admin: 'admin',
};

// Storage content is untrusted (users can edit it), so validate strictly before use.
const devSessionSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(USER_ROLES),
  portal: z.enum(PORTALS),
  displayName: z.string().min(1),
  isDevelopmentSession: z.literal(true),
});

export function createDevSession(role: UserRole): Session {
  const user = MOCK_USERS[role];
  return {
    userId: user.id,
    role,
    portal: ROLE_TO_PORTAL[role],
    displayName: user.fullName,
    isDevelopmentSession: true,
  };
}

export function readDevSession(isEnabled: boolean = env.enableDevRoleSwitcher): Session | null {
  if (!isEnabled) return null;

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const result = devSessionSchema.safeParse(JSON.parse(raw));
    if (!result.success) return null;

    // Validate restored sessions against current account status, verification, and associations.
    const validation = mockAuthService.validateSession(result.data, { allowMockAuth: isEnabled });
    return validation.valid ? result.data : null;
  } catch {
    return null;
  }
}

export function writeDevSession(
  session: Session,
  isEnabled: boolean = env.enableDevRoleSwitcher,
): void {
  if (!isEnabled) return;

  try {
    // Strip any unexpected fields so credentials or sensitive data are never persisted.
    const safePayload: Session = {
      userId: session.userId,
      role: session.role,
      portal: session.portal,
      displayName: session.displayName,
      isDevelopmentSession: session.isDevelopmentSession,
    };
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(safePayload));
  } catch {
    // Storage unavailable: the session will simply not survive a page reload.
  }
}

export function clearDevSession(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}
