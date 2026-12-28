import type { EntityId, IanaTimeZone, IsoDateString, IsoDateTimeString } from './common';

/** The four roles supported by the dashboard. */
export type UserRole = 'patient' | 'doctor' | 'caregiver' | 'admin';

export type AccountStatus = 'active' | 'inactive' | 'pending_activation';

/** Clinician verification state required before Doctor Portal access is granted. */
export type DoctorVerificationStatus = 'verified' | 'pending_verification' | 'suspended';

/** An account that can sign in to the dashboard. */
export interface User {
  id: EntityId;
  role: UserRole;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  accountStatus: AccountStatus;
  /** Used to display timestamps in the user's local time. */
  timeZone: IanaTimeZone;
  createdAt: IsoDateTimeString;
  lastLoginAt: IsoDateTimeString | null;
}

/** Clinical profile of a monitored patient (linked to a `User` account). */
export interface Patient {
  id: EntityId;
  userId: EntityId;
  fullName: string;
  dateOfBirth: IsoDateString;
  dischargeDate: IsoDateString | null;
  /** Patient's local time zone — used for schedules such as blood pressure reminders. */
  timeZone: IanaTimeZone;
  assignedDoctorIds: EntityId[];
  /** Wearable currently assigned to the patient, if any. */
  deviceId: EntityId | null;
}

export interface Doctor {
  id: EntityId;
  userId: EntityId;
  fullName: string;
  specialty: string | null;
  verificationStatus: DoctorVerificationStatus;
  assignedPatientIds: EntityId[];
}

export interface Caregiver {
  id: EntityId;
  userId: EntityId;
  fullName: string;
  /** Default relationship description; per-patient relationships live in `PatientCaregiverAssociation`. */
  relationshipToPatient: string | null;
}

/**
 * Minimal non-clinical patient summary visible to Administrators.
 * Omits date of birth, discharge notes, and all physiological measurements.
 */
export interface AdminPatientSummary {
  id: EntityId;
  userId: EntityId;
  fullName: string;
  assignedDoctorIds: EntityId[];
  /** Derived from active `PatientCaregiverAssociation` records. */
  authorizedCaregiverIds: EntityId[];
  deviceId: EntityId | null;
}
