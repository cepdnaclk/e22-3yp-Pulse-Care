import { ROUTES } from '@/constants/routes';
import type { PortalType, UserRole } from '@/types';

export const USER_ROLES = [
  'patient',
  'caregiver',
  'doctor',
  'admin',
] as const satisfies readonly UserRole[];

export interface RoleDefinition {
  role: UserRole;
  portal: PortalType;
  /** Human-readable role name shown in the UI. */
  label: string;
  /** Portal title shown on portal headers and navigation. */
  portalName: string;
  /** Canonical authenticated landing page for this role. */
  homePath: string;
  /** Dedicated portal login page for this role. */
  loginPath: string;
  /** Concise description of this role's purpose. */
  description: string;
}

/**
 * Role and portal metadata used for routing, navigation, and headers.
 * Access rules are enforced by the auth/API service layer and ultimately the backend.
 */
export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  patient: {
    role: 'patient',
    portal: 'patient',
    label: 'Patient',
    portalName: 'Patient Portal',
    homePath: ROUTES.patientDashboard,
    loginPath: ROUTES.patientLogin,
    description: 'View your heart rate, wearable connectivity, alerts and manage caregivers.',
  },
  caregiver: {
    role: 'caregiver',
    portal: 'caregiver',
    label: 'Caregiver',
    portalName: 'Caregiver Access',
    homePath: ROUTES.caregiverDashboard,
    loginPath: ROUTES.caregiverLogin,
    description: 'Support authorised patients, track blood pressure schedules and receive alerts.',
  },
  doctor: {
    role: 'doctor',
    portal: 'doctor',
    label: 'Doctor',
    portalName: 'Doctor Portal',
    homePath: ROUTES.doctorDashboard,
    loginPath: ROUTES.doctorLogin,
    description: 'Review assigned patients, cardiac trends, ECG strips and clinical alerts.',
  },
  admin: {
    role: 'admin',
    portal: 'admin',
    label: 'Administrator',
    portalName: 'Administration Portal',
    homePath: ROUTES.adminDashboard,
    loginPath: ROUTES.adminLogin,
    description: 'Manage accounts, clinician verification, associations and wearable devices.',
  },
};
