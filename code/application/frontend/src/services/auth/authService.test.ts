import { describe, expect, it } from 'vitest';
import { revokeCaregiverAssociationRecord } from '@/mocks/relationshipsStore';
import { AuthServiceError, mockAuthService } from './authService';

describe('mockAuthService', () => {
  it('authenticates valid patient, verified doctor, active caregiver, and administrator accounts', async () => {
    const patient = await mockAuthService.authenticate(
      { portal: 'patient', identifier: '195800000001', password: 'patient-demo-pass' },
      { allowMockAuth: true },
    );
    expect(patient).toMatchObject({
      userId: 'usr-patient-001',
      role: 'patient',
      portal: 'patient',
      isDevelopmentSession: true,
    });
    // Ensure passwords and NIC numbers are never stored on Session objects.
    expect('password' in patient).toBe(false);
    expect('identifier' in patient).toBe(false);

    const doctor = await mockAuthService.authenticate(
      { portal: 'doctor', identifier: '198200000021', password: 'doctor-demo-pass' },
      { allowMockAuth: true },
    );
    expect(doctor).toMatchObject({ userId: 'usr-doctor-001', role: 'doctor', portal: 'doctor' });

    const caregiver = await mockAuthService.authenticate(
      { portal: 'caregiver', identifier: '196100000011', password: 'caregiver-demo-pass' },
      { allowMockAuth: true },
    );
    expect(caregiver).toMatchObject({
      userId: 'usr-caregiver-001',
      role: 'caregiver',
      portal: 'caregiver',
    });

    const admin = await mockAuthService.authenticate(
      { portal: 'admin', identifier: 'admin.demo@pulsecare.local', password: 'admin-demo-pass' },
      { allowMockAuth: true },
    );
    expect(admin).toMatchObject({ userId: 'usr-admin-001', role: 'admin', portal: 'admin' });
  });

  it('rejects incorrect credentials and arbitrary unrecognised inputs', async () => {
    await expect(
      mockAuthService.authenticate(
        { portal: 'patient', identifier: '195800000001', password: 'wrong-password' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

    await expect(
      mockAuthService.authenticate(
        { portal: 'patient', identifier: '999999999999', password: 'any-password' },
        { allowMockAuth: true },
      ),
    ).rejects.toBeInstanceOf(AuthServiceError);
  });

  it('rejects cross-portal authentication attempts', async () => {
    await expect(
      mockAuthService.authenticate(
        { portal: 'doctor', identifier: '195800000001', password: 'patient-demo-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'WRONG_PORTAL' });

    await expect(
      mockAuthService.authenticate(
        { portal: 'admin', identifier: '195800000001', password: 'patient-demo-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'WRONG_PORTAL' });

    await expect(
      mockAuthService.authenticate(
        { portal: 'patient', identifier: '196100000011', password: 'caregiver-demo-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'WRONG_PORTAL' });
  });

  it('rejects disabled accounts and unverified doctors', async () => {
    await expect(
      mockAuthService.authenticate(
        { portal: 'patient', identifier: '196000000099', password: 'patient-demo-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_INACTIVE' });

    await expect(
      mockAuthService.authenticate(
        { portal: 'doctor', identifier: '198500000029', password: 'doctor-demo-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'DOCTOR_UNVERIFIED' });
  });

  it('rejects caregivers with only pending or revoked associations and blocks dev role switching after revocation', async () => {
    await expect(
      mockAuthService.authenticate(
        { portal: 'caregiver', identifier: '199000000013', password: 'caregiver-demo-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'NO_ACTIVE_CAREGIVER_ASSOCIATION' });

    await expect(
      mockAuthService.authenticate(
        { portal: 'caregiver', identifier: '198800000014', password: 'caregiver-demo-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'NO_ACTIVE_CAREGIVER_ASSOCIATION' });

    // Revoking primary caregiver's association blocks even the dev role switcher!
    revokeCaregiverAssociationRecord('assoc-001', 'pat-001');
    expect(() =>
      mockAuthService.createRoleSwitchSession('caregiver', { allowDevRoleSwitcher: true }),
    ).toThrow(AuthServiceError);
  });

  it('rejects mock authentication when disabled (ordinary production build behaviour)', async () => {
    await expect(
      mockAuthService.authenticate(
        { portal: 'patient', identifier: '195800000001', password: 'patient-demo-pass' },
        { allowMockAuth: false },
      ),
    ).rejects.toMatchObject({ code: 'AUTH_DISABLED' });
  });
});
