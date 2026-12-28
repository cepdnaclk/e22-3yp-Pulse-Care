import { beforeEach, describe, expect, it } from 'vitest';
import { PRIMARY_PATIENT_ID, SECONDARY_PATIENT_ID } from '@/mocks/dataset';
import { updateMockConfig } from '@/mocks/scenarios';
import { mockAuthService } from '@/services/auth/authService';
import { createDevSession } from '@/services/auth/devSession';
import type { Session } from '@/types';
import { getHeartRateReadings } from './monitoringService';
import { getPatients } from './patientsService';
import {
  activateCaregiverInvitation,
  getPatientCaregiverAssociations,
  invitePatientCaregiver,
  revokePatientCaregiver,
} from './relationshipsService';

describe('patient-caregiver relationships and live access revocation', () => {
  beforeEach(() => {
    updateMockConfig({ latencyMs: 0, simulateServerError: false });
  });

  it('allows active caregiver access, denies pending/revoked/unrelated patients, and removes access immediately on revocation', async () => {
    const patientSession = createDevSession('patient');
    const activeCaregiver = createDevSession('caregiver');
    const pendingCaregiver: Session = {
      userId: 'usr-caregiver-003',
      role: 'caregiver',
      portal: 'caregiver',
      displayName: 'Sanduni Jayasinghe',
      isDevelopmentSession: true,
    };
    const revokedCaregiver: Session = {
      userId: 'usr-caregiver-004',
      role: 'caregiver',
      portal: 'caregiver',
      displayName: 'Kasun Silva',
      isDevelopmentSession: true,
    };

    // Active caregiver sees only Sunil (pat-001), not Nimal (pat-002).
    expect((await getPatients(activeCaregiver)).map((p) => p.id)).toEqual([PRIMARY_PATIENT_ID]);
    await expect(getHeartRateReadings(activeCaregiver, SECONDARY_PATIENT_ID)).rejects.toMatchObject(
      { status: 403 },
    );

    // Pending and revoked caregivers cannot access any patient data.
    expect(await getPatients(pendingCaregiver)).toEqual([]);
    expect(await getPatients(revokedCaregiver)).toEqual([]);
    await expect(getHeartRateReadings(pendingCaregiver, PRIMARY_PATIENT_ID)).rejects.toMatchObject({
      status: 403,
    });

    // Patient revokes Kamala's active association -> existing caregiver session immediately loses access.
    await revokePatientCaregiver(patientSession, PRIMARY_PATIENT_ID, 'assoc-001');
    expect(await getPatients(activeCaregiver)).toEqual([]);
    await expect(getHeartRateReadings(activeCaregiver, PRIMARY_PATIENT_ID)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('supports inviting and activating an additional caregiver while rejecting invalid invitation codes', async () => {
    const patientSession = createDevSession('patient');

    // Invalid invitation code is rejected.
    await expect(
      activateCaregiverInvitation(
        {
          invitationCode: 'PC-INV-DOES-NOT-EXIST',
          caregiverNic: '199000000013',
          password: 'new-demo-password',
        },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ status: 400 });

    // Valid patient-created synthetic invitation activates cleanly.
    const invited = await invitePatientCaregiver(patientSession, PRIMARY_PATIENT_ID, {
      caregiverName: 'Nadeesha Jayasinghe',
      caregiverNic: '199500000018',
      relationshipDescription: 'Daughter',
    });
    expect(invited.status).toBe('pending');
    expect(invited.invitationCode).toBeTruthy();

    const activated = await activateCaregiverInvitation(
      {
        invitationCode: invited.invitationCode ?? '',
        caregiverNic: '199500000018',
        password: 'new-demo-password',
      },
      { allowMockAuth: true },
    );
    expect(activated.status).toBe('active');
    expect(activated.activatedAt).not.toBeNull();

    const list = await getPatientCaregiverAssociations(patientSession, PRIMARY_PATIENT_ID);
    const activeForSunil = list.filter((item) => item.status === 'active');
    // Multi-caregiver support: Kamala + newly activated Nadeesha are both active for Sunil.
    expect(activeForSunil.length).toBe(2);
  });

  it('rejects caregiver invitations whose identifier conflicts with non-caregiver accounts without altering their credentials', async () => {
    const patientSession = createDevSession('patient');

    // Patient NIC conflict (own NIC and another patient's NIC)
    await expect(
      invitePatientCaregiver(patientSession, PRIMARY_PATIENT_ID, {
        caregiverName: 'Sunil Duplicate',
        caregiverNic: '195800000001',
        relationshipDescription: 'Self',
      }),
    ).rejects.toMatchObject({ status: 409, body: { code: 'IDENTIFIER_CONFLICT' } });

    await expect(
      invitePatientCaregiver(patientSession, PRIMARY_PATIENT_ID, {
        caregiverName: 'Nimal Conflict',
        caregiverNic: '196300000002',
        relationshipDescription: 'Brother',
      }),
    ).rejects.toMatchObject({ status: 409, body: { code: 'IDENTIFIER_CONFLICT' } });

    // Doctor NIC conflict
    await expect(
      invitePatientCaregiver(patientSession, PRIMARY_PATIENT_ID, {
        caregiverName: 'Dr Anjali Conflict',
        caregiverNic: '198200000021',
        relationshipDescription: 'Doctor',
      }),
    ).rejects.toMatchObject({ status: 409, body: { code: 'IDENTIFIER_CONFLICT' } });

    // Administrator identifier conflict (case-insensitive)
    await expect(
      invitePatientCaregiver(patientSession, PRIMARY_PATIENT_ID, {
        caregiverName: 'Admin Conflict',
        caregiverNic: 'ADMIN.DEMO@PULSECARE.LOCAL',
        relationshipDescription: 'Admin',
      }),
    ).rejects.toMatchObject({ status: 409, body: { code: 'IDENTIFIER_CONFLICT' } });

    // Verify none of the non-caregiver credentials were overwritten or broken.
    await expect(
      mockAuthService.authenticate(
        { portal: 'patient', identifier: '195800000001', password: 'patient-demo-pass' },
        { allowMockAuth: true },
      ),
    ).resolves.toMatchObject({ userId: 'usr-patient-001', role: 'patient' });

    await expect(
      mockAuthService.authenticate(
        { portal: 'doctor', identifier: '198200000021', password: 'doctor-demo-pass' },
        { allowMockAuth: true },
      ),
    ).resolves.toMatchObject({ userId: 'usr-doctor-001', role: 'doctor' });

    await expect(
      mockAuthService.authenticate(
        { portal: 'admin', identifier: 'admin.demo@pulsecare.local', password: 'admin-demo-pass' },
        { allowMockAuth: true },
      ),
    ).resolves.toMatchObject({ userId: 'usr-admin-001', role: 'admin' });
  });

  it('preserves existing caregiver credentials when inviting and activating an existing caregiver', async () => {
    const sunilSession = createDevSession('patient');
    const nimalSession: Session = {
      userId: 'usr-patient-002',
      role: 'patient',
      portal: 'patient',
      displayName: 'Nimal Perera',
      isDevelopmentSession: true,
    };

    // 1. Existing active caregiver Dilshan (currently active for Nimal) is invited by Sunil.
    const dilshanInvite = await invitePatientCaregiver(sunilSession, PRIMARY_PATIENT_ID, {
      caregiverName: 'Dilshan Perera',
      caregiverNic: '199100000012',
      relationshipDescription: 'Family friend',
    });
    expect(dilshanInvite.status).toBe('pending');
    expect(dilshanInvite.caregiverUserId).toBe('usr-caregiver-002');

    // Inviting Dilshan must not overwrite or clear his current credentials.
    await expect(
      mockAuthService.authenticate(
        { portal: 'caregiver', identifier: '199100000012', password: 'caregiver-demo-pass' },
        { allowMockAuth: true },
      ),
    ).resolves.toMatchObject({ userId: 'usr-caregiver-002', role: 'caregiver' });

    // Activating the new association with a different password must NOT overwrite his current password.
    const dilshanActivated = await activateCaregiverInvitation(
      {
        invitationCode: dilshanInvite.invitationCode ?? '',
        caregiverNic: '199100000012',
        password: 'attempted-overwrite-pass',
      },
      { allowMockAuth: true },
    );
    expect(dilshanActivated.status).toBe('active');

    const dilshanSession = await mockAuthService.authenticate(
      { portal: 'caregiver', identifier: '199100000012', password: 'caregiver-demo-pass' },
      { allowMockAuth: true },
    );
    expect(dilshanSession.userId).toBe('usr-caregiver-002');
    expect((await getPatients(dilshanSession)).map((p) => p.id).sort()).toEqual([
      PRIMARY_PATIENT_ID,
      SECONDARY_PATIENT_ID,
    ]);

    await expect(
      mockAuthService.authenticate(
        { portal: 'caregiver', identifier: '199100000012', password: 'attempted-overwrite-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

    // 2. A newly invited & activated caregiver invited by a second patient also keeps their initial password.
    const firstInvite = await invitePatientCaregiver(sunilSession, PRIMARY_PATIENT_ID, {
      caregiverName: 'Nadeesha Jayasinghe',
      caregiverNic: '199500000018',
      relationshipDescription: 'Daughter',
    });
    await activateCaregiverInvitation(
      {
        invitationCode: firstInvite.invitationCode ?? '',
        caregiverNic: '199500000018',
        password: 'nadeesha-original-pass',
      },
      { allowMockAuth: true },
    );

    const secondInvite = await invitePatientCaregiver(nimalSession, SECONDARY_PATIENT_ID, {
      caregiverName: 'Nadeesha Jayasinghe',
      caregiverNic: '199500000018',
      relationshipDescription: 'Neighbour',
    });
    await activateCaregiverInvitation(
      {
        invitationCode: secondInvite.invitationCode ?? '',
        caregiverNic: '199500000018',
        password: 'nadeesha-overwrite-pass',
      },
      { allowMockAuth: true },
    );

    await expect(
      mockAuthService.authenticate(
        { portal: 'caregiver', identifier: '199500000018', password: 'nadeesha-original-pass' },
        { allowMockAuth: true },
      ),
    ).resolves.toMatchObject({ role: 'caregiver' });

    await expect(
      mockAuthService.authenticate(
        { portal: 'caregiver', identifier: '199500000018', password: 'nadeesha-overwrite-pass' },
        { allowMockAuth: true },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});
