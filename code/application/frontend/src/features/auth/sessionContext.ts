import { createContext } from 'react';
import type { PortalCredentialsInput, Session, SessionValidationResult, UserRole } from '@/types';

export interface SessionContextValue {
  session: Session | null;
  /** Live validation status of the active session (e.g. if a caregiver association is revoked). */
  sessionValidation: SessionValidationResult;
  /** Whether synthetic mock authentication / development role switching is enabled in this build. */
  devRoleSwitcherEnabled: boolean;
  /** Portal-specific mock sign-in using synthetic credentials. */
  signInWithCredentials: (input: PortalCredentialsInput) => Promise<Session>;
  /**
   * Development only: start a synthetic session for the chosen role.
   * Still enforces account-status, verification, and caregiver association checks.
   * Returns `null` when development role switching is disabled or validation fails.
   */
  signInAsRole: (role: UserRole) => Session | null;
  signOut: () => void;
}

export const SessionContext = createContext<SessionContextValue | null>(null);
