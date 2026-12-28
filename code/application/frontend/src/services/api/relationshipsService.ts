import { env } from '@/config/env';
import {
  activateCaregiverInvitationRecord,
  createCaregiverInvitationRecord,
  getAssociationsForPatient,
  RelationshipStoreError,
  revokeCaregiverAssociationRecord,
} from '@/mocks/relationshipsStore';
import { ApiError, apiRequest } from '@/services/api/httpClient';
import { executeMockRequest } from '@/services/api/mockRuntime';
import { assertCanAccessClinicalPatient } from '@/services/api/permissions';
import type {
  ActivateCaregiverInvitationInput,
  CreateCaregiverInvitationInput,
  EntityId,
  PatientCaregiverAssociation,
  Session,
} from '@/types';

/**
 * Returns the caregiver associations for a patient.
 * Patients can view/manage their own associations; doctors can view their assigned patients.
 */
export async function getPatientCaregiverAssociations(
  session: Session,
  patientId: EntityId,
): Promise<PatientCaregiverAssociation[]> {
  if (!env.useMockApi) {
    return apiRequest<PatientCaregiverAssociation[]>(`/patients/${patientId}/caregivers`);
  }

  return executeMockRequest((dataset) => {
    if (session.role === 'caregiver') {
      throw new ApiError('Caregivers cannot manage other caregiver associations.', 403, {
        code: 'FORBIDDEN',
      });
    }
    assertCanAccessClinicalPatient(session, patientId, dataset);
    return getAssociationsForPatient(patientId);
  });
}

/**
 * Initiates a synthetic development-only caregiver invitation for the signed-in patient.
 * Does NOT send real emails or SMS messages.
 *
 * Mock mode note: invitations are stored in-memory only and do not persist across page reloads.
 * Identifiers belonging to non-caregiver accounts are rejected with HTTP 409 (`IDENTIFIER_CONFLICT`).
 */
export async function invitePatientCaregiver(
  session: Session,
  patientId: EntityId,
  input: CreateCaregiverInvitationInput,
): Promise<PatientCaregiverAssociation> {
  if (!env.useMockApi) {
    return apiRequest<PatientCaregiverAssociation>(`/patients/${patientId}/caregivers/invite`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  return executeMockRequest((dataset) => {
    if (session.role !== 'patient') {
      throw new ApiError('Only the patient can initiate a caregiver invitation here.', 403, {
        code: 'PATIENT_ONLY',
      });
    }
    assertCanAccessClinicalPatient(session, patientId, dataset);
    try {
      return createCaregiverInvitationRecord(patientId, input);
    } catch (error) {
      if (error instanceof RelationshipStoreError && error.code === 'IDENTIFIER_CONFLICT') {
        throw new ApiError(error.message, 409, { code: error.code });
      }
      throw error;
    }
  });
}

/**
 * Revokes an existing pending or active caregiver association.
 *
 * Mock mode note: revocations are held in-memory only and reset on page reload.
 */
export async function revokePatientCaregiver(
  session: Session,
  patientId: EntityId,
  associationId: EntityId,
): Promise<PatientCaregiverAssociation> {
  if (!env.useMockApi) {
    return apiRequest<PatientCaregiverAssociation>(
      `/patients/${patientId}/caregivers/${associationId}/revoke`,
      { method: 'POST' },
    );
  }

  return executeMockRequest((dataset) => {
    if (session.role !== 'patient') {
      throw new ApiError('Only the patient can revoke a caregiver association here.', 403, {
        code: 'PATIENT_ONLY',
      });
    }
    assertCanAccessClinicalPatient(session, patientId, dataset);
    const revoked = revokeCaregiverAssociationRecord(associationId, patientId);
    if (!revoked) {
      throw new ApiError('Caregiver association not found.', 404, { code: 'NOT_FOUND' });
    }
    return revoked;
  });
}

/**
 * Activates a pending synthetic caregiver invitation.
 * Blocked when development/mock authentication is disabled.
 *
 * Mock mode note: activations and dynamically registered caregiver credentials are
 * stored in-memory only and do not persist across page reloads. Existing active
 * caregiver accounts retain their current credentials.
 */
export async function activateCaregiverInvitation(
  input: ActivateCaregiverInvitationInput,
  options?: { allowMockAuth?: boolean },
): Promise<PatientCaregiverAssociation> {
  const allowMockAuth = options?.allowMockAuth ?? env.enableDevRoleSwitcher;
  if (!env.useMockApi) {
    return apiRequest<PatientCaregiverAssociation>('/caregivers/activate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  if (!allowMockAuth) {
    throw new ApiError('Invitation activation is unavailable in this build.', 403, {
      code: 'AUTH_DISABLED',
    });
  }

  return executeMockRequest(() => {
    const activated = activateCaregiverInvitationRecord(input);
    if (!activated) {
      throw new ApiError(
        'The invitation code or NIC number does not match an active pending invitation.',
        400,
        { code: 'INVALID_INVITATION' },
      );
    }
    return activated;
  });
}
