import type { EntityId } from './common';
import type { UserRole } from './user';

/** Distinct authentication contexts across the three portals (Patient + Caregiver, Doctor, Admin). */
export type PortalType = 'patient' | 'caregiver' | 'doctor' | 'admin';

/**
 * Frontend session information.
 *
 * Intentionally excludes passwords, NIC numbers, real access tokens, and sensitive
 * patient data so browser storage never holds private credentials or clinical records.
 * Route protection based on this is a UX convenience only — real authorisation MUST
 * be enforced by the future FastAPI backend.
 */
export interface Session {
  userId: EntityId;
  role: UserRole;
  portal: PortalType;
  displayName: string;
  /** `true` while authenticated through synthetic mock authentication or dev role switching. */
  isDevelopmentSession: boolean;
}

export type AuthErrorCode =
  | 'AUTH_DISABLED'
  | 'INVALID_CREDENTIALS'
  | 'WRONG_PORTAL'
  | 'ACCOUNT_INACTIVE'
  | 'DOCTOR_UNVERIFIED'
  | 'NO_ACTIVE_CAREGIVER_ASSOCIATION'
  | 'INVALID_INVITATION';

export interface PortalCredentialsInput {
  portal: PortalType;
  /** NIC string for patient/caregiver/doctor portals, or admin identifier/email for admin portal. */
  identifier: string;
  password: string;
}

export interface SessionValidationResult {
  valid: boolean;
  reason?: AuthErrorCode;
  message?: string;
}
