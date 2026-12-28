import { renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '@/app/providers';
import { ROUTES } from '@/constants/routes';
import { useSession } from '@/features/auth/hooks/useSession';
import type { UserRole } from '@/types';
import { renderRoute } from './renderRoute';

describe('route smoke tests & legacy URL compatibility', () => {
  it('redirects unauthenticated root visits directly to /patient/login without an intermediate entry page', async () => {
    const { router } = renderRoute(ROUTES.root);

    expect(await screen.findByRole('heading', { name: 'Patient Sign In' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROUTES.patientLogin);
    expect(screen.getByRole('link', { name: /Access as a Caregiver/i })).toHaveAttribute(
      'href',
      ROUTES.caregiverLogin,
    );
    expect(
      screen.queryByRole('link', { name: /Back to Pulse Care portals/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Admin/i })).not.toBeInTheDocument();
  });

  it.each<[UserRole, string, string]>([
    ['patient', ROUTES.patientDashboard, 'Hello, Sunil'],
    ['caregiver', ROUTES.caregiverDashboard, 'Caregiver overview'],
    ['doctor', ROUTES.doctorDashboard, 'Patients overview'],
    ['admin', ROUTES.adminDashboard, 'System overview'],
  ])(
    'redirects authenticated root visits (/) for %s to %s',
    async (role, expectedPath, heading) => {
      const { router } = renderRoute(ROUTES.root, { signedInAs: role });

      expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(expectedPath);
    },
  );

  it('preserves independent doctor, caregiver, and admin login pages without obsolete entry links', async () => {
    const doctorLogin = renderRoute(ROUTES.doctorLogin);
    expect(await screen.findByRole('heading', { name: 'Clinician Sign In' })).toBeInTheDocument();
    expect(doctorLogin.router.state.location.pathname).toBe(ROUTES.doctorLogin);
    expect(
      screen.queryByRole('link', { name: /Back to Pulse Care portals/i }),
    ).not.toBeInTheDocument();
    doctorLogin.unmount();

    const caregiverLogin = renderRoute(ROUTES.caregiverLogin);
    expect(await screen.findByRole('heading', { name: 'Caregiver Access' })).toBeInTheDocument();
    expect(caregiverLogin.router.state.location.pathname).toBe(ROUTES.caregiverLogin);
    expect(screen.getByRole('link', { name: /Back to Patient Portal sign in/i })).toHaveAttribute(
      'href',
      ROUTES.patientLogin,
    );
    caregiverLogin.unmount();

    const adminLogin = renderRoute(ROUTES.adminLogin);
    expect(
      await screen.findByRole('heading', { name: 'Administrator Sign In' }),
    ).toBeInTheDocument();
    expect(adminLogin.router.state.location.pathname).toBe(ROUTES.adminLogin);
    expect(
      screen.queryByRole('link', { name: /Return to Pulse Care entry/i }),
    ).not.toBeInTheDocument();
  });

  it.each<[string, string, string]>([
    [ROUTES.patientDashboard, ROUTES.patientLogin, 'Patient Sign In'],
    [ROUTES.patientCaregivers, ROUTES.patientLogin, 'Patient Sign In'],
    [ROUTES.caregiverDashboard, ROUTES.caregiverLogin, 'Caregiver Access'],
    [ROUTES.doctorDashboard, ROUTES.doctorLogin, 'Clinician Sign In'],
    [ROUTES.adminDashboard, ROUTES.adminLogin, 'Administrator Sign In'],
  ])(
    'redirects unauthenticated direct access to %s to its dedicated portal login %s',
    async (protectedPath, expectedLoginPath, loginHeading) => {
      const { router } = renderRoute(protectedPath);

      expect(await screen.findByRole('heading', { name: loginHeading })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(expectedLoginPath);
    },
  );

  it.each<[UserRole, string, string]>([
    ['patient', ROUTES.patientDashboard, 'Hello, Sunil'],
    ['caregiver', ROUTES.caregiverDashboard, 'Caregiver overview'],
    ['doctor', ROUTES.doctorDashboard, 'Patients overview'],
    ['admin', ROUTES.adminDashboard, 'System overview'],
  ])('renders the %s dashboard at %s for a signed-in %s', async (role, path, heading) => {
    renderRoute(path, { signedInAs: role });

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(screen.getByText(/Synthetic data only/)).toBeInTheDocument();
  });

  it('enforces independent role guards between patient and caregiver sub-portal routes', async () => {
    const patientAttempt = renderRoute(ROUTES.caregiverDashboard, { signedInAs: 'patient' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hello, Sunil' }),
    ).toBeInTheDocument();
    expect(patientAttempt.router.state.location.pathname).toBe(ROUTES.patientDashboard);
    patientAttempt.unmount();

    const caregiverAttempt = renderRoute(ROUTES.patientDashboard, { signedInAs: 'caregiver' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Caregiver overview' }),
    ).toBeInTheDocument();
    expect(caregiverAttempt.router.state.location.pathname).toBe(ROUTES.caregiverDashboard);
  });

  it('maintains legacy compatibility redirects without bypassing authentication', async () => {
    const legacyLogin = renderRoute(ROUTES.legacyLogin);
    expect(await screen.findByRole('heading', { name: 'Patient Sign In' })).toBeInTheDocument();
    expect(legacyLogin.router.state.location.pathname).toBe(ROUTES.patientLogin);
    legacyLogin.unmount();

    // Unauthenticated legacy /doctor -> /doctor/dashboard -> /doctor/login
    const legacyDoctorUnauth = renderRoute(ROUTES.legacyDoctor);
    expect(await screen.findByRole('heading', { name: 'Clinician Sign In' })).toBeInTheDocument();
    expect(legacyDoctorUnauth.router.state.location.pathname).toBe(ROUTES.doctorLogin);
    legacyDoctorUnauth.unmount();

    // Authenticated legacy /login -> / -> role dashboard
    const legacyLoginAuth = renderRoute(ROUTES.legacyLogin, { signedInAs: 'doctor' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Patients overview' }),
    ).toBeInTheDocument();
    expect(legacyLoginAuth.router.state.location.pathname).toBe(ROUTES.doctorDashboard);
    legacyLoginAuth.unmount();

    // Authenticated legacy /caregiver -> /patient/caregiver/dashboard
    const legacyCaregiverAuth = renderRoute(ROUTES.legacyCaregiver, { signedInAs: 'caregiver' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Caregiver overview' }),
    ).toBeInTheDocument();
    expect(legacyCaregiverAuth.router.state.location.pathname).toBe(ROUTES.caregiverDashboard);
  });

  it('signs out cleanly and redirects to the user portal login page', async () => {
    const { router, user } = renderRoute(ROUTES.doctorDashboard, { signedInAs: 'doctor' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Patients overview' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Clinician Sign In' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROUTES.doctorLogin);
  });

  it('shows a not-found page for unknown routes', async () => {
    renderRoute('/does-not-exist');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('blocks protected routes and ignores stored dev sessions when mock auth is disabled', async () => {
    const { router } = renderRoute(ROUTES.patientDashboard, {
      allowDevRoleSwitcher: false,
      seedStoredDevRole: 'patient',
    });

    expect(await screen.findByText('Authentication not yet enabled')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROUTES.patientLogin);
  });

  it('prevents signInAsRole from establishing a session when dev role switching is disabled', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AppProviders allowDevRoleSwitcher={false}>{children}</AppProviders>
    );

    const { result } = renderHook(() => useSession(), { wrapper });
    expect(result.current.session).toBeNull();
    expect(result.current.signInAsRole('admin')).toBeNull();
    expect(result.current.session).toBeNull();
  });
});
