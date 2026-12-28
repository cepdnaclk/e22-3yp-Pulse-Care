import type { EntityId, IsoDateTimeString } from './common';

export type CaregiverAssociationStatus = 'pending' | 'active' | 'revoked';

/**
 * Authoritative patient–caregiver relationship record.
 *
 * Replaces contradictory patient-to-caregiver and caregiver-to-patient arrays.
 * Supports one patient having multiple caregivers and one caregiver supporting
 * multiple authorised patients. Only `active` associations authorise data access.
 */
export interface PatientCaregiverAssociation {
  id: EntityId;
  patientId: EntityId;
  caregiverId: EntityId;
  caregiverUserId: EntityId;
  caregiverName: string;
  relationshipDescription: string;
  status: CaregiverAssociationStatus;
  invitedAt: IsoDateTimeString;
  activatedAt: IsoDateTimeString | null;
  revokedAt: IsoDateTimeString | null;
  /** Synthetic development-only invitation code for `/patient/caregiver/activate`. */
  invitationCode: string | null;
}

export interface CreateCaregiverInvitationInput {
  caregiverName: string;
  caregiverNic: string;
  relationshipDescription: string;
}

export interface ActivateCaregiverInvitationInput {
  invitationCode: string;
  caregiverNic: string;
  password: string;
}
