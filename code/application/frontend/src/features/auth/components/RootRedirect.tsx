import { Navigate } from 'react-router';
import { ROLE_DEFINITIONS } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { useSession } from '../hooks/useSession';

/**
 * Root route (`/`) redirect handler.
 *
 * - Authenticated users with a valid session are redirected directly to their
 *   authorised portal dashboard.
 * - Unauthenticated visits are redirected directly to `/patient/login`.
 */
export function RootRedirect() {
  const { session } = useSession();
  if (session) {
    return <Navigate to={ROLE_DEFINITIONS[session.role].homePath} replace />;
  }
  return <Navigate to={ROUTES.patientLogin} replace />;
}
