import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ROLE_DEFINITIONS } from '@/constants/roles';
import type { UserRole } from '@/types';
import { useSession } from '../hooks/useSession';

interface RequireRoleProps {
  role: UserRole;
  children: ReactNode;
}

/**
 * Independent navigation guard for each protected portal area.
 *
 * - Not signed in (or session invalidated, e.g. revoked caregiver association)
 *   -> redirect to THAT portal's dedicated login page, carrying safe post-login state.
 * - Signed in as a different role -> redirect to that user's own authorised dashboard.
 *
 * Caregiver routes use their own `<RequireRole role="caregiver">` and never inherit
 * the patient-only guard even though their URL lives under `/patient/caregiver/...`.
 *
 * Real authorisation MUST be enforced by the future backend.
 */
export function RequireRole({ role, children }: RequireRoleProps) {
  const { session, sessionValidation } = useSession();
  const location = useLocation();

  if (session === null) {
    const notice =
      !sessionValidation.valid &&
      sessionValidation.reason &&
      sessionValidation.reason !== 'INVALID_CREDENTIALS' &&
      sessionValidation.reason !== 'AUTH_DISABLED'
        ? sessionValidation.message
        : undefined;

    return (
      <Navigate
        to={ROLE_DEFINITIONS[role].loginPath}
        replace
        state={{
          from: location.pathname,
          notice,
        }}
      />
    );
  }

  if (session.role !== role) {
    return <Navigate to={ROLE_DEFINITIONS[session.role].homePath} replace />;
  }

  return children;
}
