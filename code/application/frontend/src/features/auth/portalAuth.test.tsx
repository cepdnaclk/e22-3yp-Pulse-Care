import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ROUTES } from '@/constants/routes';
import { revokeCaregiverAssociationRecord } from '@/mocks/relationshipsStore';
import { updateMockConfig } from '@/mocks/scenarios';
import { renderRoute } from '@/tests/renderRoute';

describe('portal authentication flows & patient caregiver management UI', () => {
  beforeEach(() => {
    updateMockConfig({ latencyMs: 0, simulateServerError: false });
  });

  it('signs in a patient via /patient/login, supports password visibility toggle and forgot password notice', async () => {
    const { router, user } = renderRoute(ROUTES.patientLogin);

    const nicInput = await screen.findByLabelText(/NIC number/i);
    const passwordInput = screen.getByLabelText(/^Password/i);

    expect(passwordInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(
      screen.getByRole('dialog', { name: 'Password recovery unavailable' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Understood' }));

    await user.type(nicInput, '195800000001');
    await user.type(passwordInput, 'patient-demo-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in to Patient Portal' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hello, Sunil' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROUTES.patientDashboard);
  });

  it('rejects unverified doctor on /doctor/login and allows verified doctor sign-in', async () => {
    const { router, user } = renderRoute(ROUTES.doctorLogin);

    const nicInput = await screen.findByLabelText(/Clinician NIC number/i);
    const passwordInput = screen.getByLabelText(/^Password/i);

    await user.type(nicInput, '198500000029');
    await user.type(passwordInput, 'doctor-demo-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in to Doctor Portal' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/pending verification/i);
    expect(router.state.location.pathname).toBe(ROUTES.doctorLogin);

    await user.clear(nicInput);
    await user.type(nicInput, '198200000021');
    await user.click(screen.getByRole('button', { name: 'Sign in to Doctor Portal' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Patients overview' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROUTES.doctorDashboard);
  });

  it('signs in an administrator via /admin/login and blocks cross-portal patient credentials', async () => {
    const { router, user } = renderRoute(ROUTES.adminLogin);

    const idInput = await screen.findByLabelText(/Administrator email or identifier/i);
    const passwordInput = screen.getByLabelText(/^Password/i);

    await user.type(idInput, '195800000001');
    await user.type(passwordInput, 'patient-demo-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in to Administration Portal' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot sign in through/i);

    await user.clear(idInput);
    await user.clear(passwordInput);
    await user.type(idInput, 'admin.demo@pulsecare.local');
    await user.type(passwordInput, 'admin-demo-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in to Administration Portal' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'System overview' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROUTES.adminDashboard);
  });

  it('activates a pending caregiver invitation via /patient/caregiver/activate and signs in afterwards', async () => {
    const { router, user } = renderRoute(ROUTES.caregiverActivate);

    await user.type(await screen.findByLabelText(/Invitation code/i), 'PC-INV-2026-SANDUNI');
    await user.type(screen.getByLabelText(/Caregiver NIC number/i), '199000000013');
    await user.type(screen.getByLabelText(/Create password/i), 'sanduni-demo-pass');
    await user.click(screen.getByRole('button', { name: 'Activate Caregiver Account' }));

    expect(await screen.findByText(/Caregiver invitation activated/i)).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Continue to Caregiver Sign In/i }));
    expect(router.state.location.pathname).toBe(ROUTES.caregiverLogin);

    await user.type(screen.getByLabelText(/Caregiver NIC number/i), '199000000013');
    await user.type(screen.getByLabelText(/^Password/i), 'sanduni-demo-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in as Caregiver' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Caregiver overview' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROUTES.caregiverDashboard);
  });

  it('immediately removes dashboard access when a caregiver association is revoked mid-session', async () => {
    const { router } = renderRoute(ROUTES.caregiverDashboard, { signedInAs: 'caregiver' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Caregiver overview' }),
    ).toBeInTheDocument();

    // Simulate the patient revoking the caregiver's sole active association while signed in.
    act(() => {
      revokeCaregiverAssociationRecord('assoc-001', 'pat-001');
    });

    expect(await screen.findByRole('heading', { name: 'Caregiver Access' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROUTES.caregiverLogin);
    expect(screen.getByText(/No active patient association was found/i)).toBeInTheDocument();
  });

  it('lets a patient view, invite, and revoke caregivers on /patient/dashboard/caregivers', async () => {
    const { user } = renderRoute(ROUTES.patientCaregivers, { signedInAs: 'patient' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Authorised caregivers' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Kamala Jayasinghe')).toBeInTheDocument();
    expect(screen.getByText('Sanduni Jayasinghe')).toBeInTheDocument();

    // Create a synthetic invitation
    await user.type(screen.getByLabelText(/Caregiver full name/i), 'Nadeesha Jayasinghe');
    await user.type(screen.getByLabelText(/Caregiver NIC number/i), '199500000018');
    await user.type(screen.getByLabelText(/^Relationship/i), 'Daughter');
    await user.click(screen.getByRole('button', { name: /Create synthetic invitation/i }));

    expect(await screen.findByText('Nadeesha Jayasinghe')).toBeInTheDocument();

    // Revoke Kamala's association via confirmation dialog
    const revokeButtons = screen.getAllByRole('button', { name: 'Revoke access' });
    const targetButton = revokeButtons[revokeButtons.length - 1];
    expect(targetButton).toBeDefined();
    if (targetButton) {
      await user.click(targetButton);
    }
    const dialog = screen.getByRole('dialog', { name: 'Revoke caregiver access?' });
    expect(dialog).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: 'Revoke access' });
    const confirmButton = confirmButtons[confirmButtons.length - 1];
    if (confirmButton) {
      await user.click(confirmButton);
    }
    expect(await screen.findByText(/Access revoked for/i)).toBeInTheDocument();
  });

  it('displays an error when inviting a conflicting non-caregiver NIC and documents in-memory mock data', async () => {
    const { user } = renderRoute(ROUTES.patientCaregivers, { signedInAs: 'patient' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Authorised caregivers' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/do not persist across page reloads/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Caregiver full name/i), 'Dr Anjali Conflict');
    await user.type(screen.getByLabelText(/Caregiver NIC number/i), '198200000021');
    await user.type(screen.getByLabelText(/^Relationship/i), 'Doctor');
    await user.click(screen.getByRole('button', { name: /Create synthetic invitation/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/non-caregiver account/i);
    expect(screen.queryByText('Dr Anjali Conflict')).not.toBeInTheDocument();
  });
});
