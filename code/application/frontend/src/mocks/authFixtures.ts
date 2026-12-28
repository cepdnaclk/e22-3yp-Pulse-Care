import type { PortalType, UserRole } from '@/types';

/**
 * SYNTHETIC DEVELOPMENT-ONLY CREDENTIAL FIXTURES.
 *
 * These are explicitly fictional accounts for local development and review.
 * Never store passwords or real NIC numbers in browser storage, session objects,
 * or production bundles.
 */
export interface MockAuthCredential {
  userId: string;
  role: UserRole;
  portal: PortalType;
  /** Kept strictly as a string (synthetic Sri Lankan-style NIC or admin identifier). */
  identifier: string;
  password: string;
  displayLabel: string;
  note?: string;
}

export const INITIAL_MOCK_CREDENTIALS: readonly MockAuthCredential[] = [
  {
    userId: 'usr-patient-001',
    role: 'patient',
    portal: 'patient',
    identifier: '195800000001',
    password: 'patient-demo-pass',
    displayLabel: 'Sunil Jayasinghe (Active patient)',
  },
  {
    userId: 'usr-patient-002',
    role: 'patient',
    portal: 'patient',
    identifier: '196300000002',
    password: 'patient-demo-pass',
    displayLabel: 'Nimal Perera (Active patient)',
  },
  {
    userId: 'usr-patient-disabled',
    role: 'patient',
    portal: 'patient',
    identifier: '196000000099',
    password: 'patient-demo-pass',
    displayLabel: 'Saman Wijesinghe (Inactive account)',
    note: 'Used to verify disabled-account rejection.',
  },
  {
    userId: 'usr-caregiver-001',
    role: 'caregiver',
    portal: 'caregiver',
    identifier: '196100000011',
    password: 'caregiver-demo-pass',
    displayLabel: 'Kamala Jayasinghe (Active caregiver for Sunil)',
  },
  {
    userId: 'usr-caregiver-002',
    role: 'caregiver',
    portal: 'caregiver',
    identifier: '199100000012',
    password: 'caregiver-demo-pass',
    displayLabel: 'Dilshan Perera (Active caregiver for Nimal)',
  },
  {
    userId: 'usr-caregiver-003',
    role: 'caregiver',
    portal: 'caregiver',
    identifier: '199000000013',
    password: 'caregiver-demo-pass',
    displayLabel: 'Sanduni Jayasinghe (Pending invitation)',
    note: 'Invitation code: PC-INV-2026-SANDUNI',
  },
  {
    userId: 'usr-caregiver-004',
    role: 'caregiver',
    portal: 'caregiver',
    identifier: '198800000014',
    password: 'caregiver-demo-pass',
    displayLabel: 'Kasun Silva (Revoked association)',
    note: 'Used to verify revoked caregiver rejection.',
  },
  {
    userId: 'usr-doctor-001',
    role: 'doctor',
    portal: 'doctor',
    identifier: '198200000021',
    password: 'doctor-demo-pass',
    displayLabel: 'Dr. Anjali Fernando (Verified cardiologist)',
  },
  {
    userId: 'usr-doctor-002',
    role: 'doctor',
    portal: 'doctor',
    identifier: '197900000022',
    password: 'doctor-demo-pass',
    displayLabel: 'Dr. Ruwan Wickramasinghe (Verified physician)',
  },
  {
    userId: 'usr-doctor-unverified',
    role: 'doctor',
    portal: 'doctor',
    identifier: '198500000029',
    password: 'doctor-demo-pass',
    displayLabel: 'Dr. Chaminda Rathnayake (Pending verification)',
    note: 'Used to verify unverified doctor rejection.',
  },
  {
    userId: 'usr-admin-001',
    role: 'admin',
    portal: 'admin',
    identifier: 'admin.demo@pulsecare.local',
    password: 'admin-demo-pass',
    displayLabel: 'System Administrator',
  },
];

/**
 * In-memory dynamic caregiver credentials created or activated during this runtime.
 * Not persisted to browser storage — resets to `INITIAL_MOCK_CREDENTIALS` on page reload.
 */
let dynamicCredentials: MockAuthCredential[] = [];

export function getAllMockCredentials(): MockAuthCredential[] {
  const overridden = new Set(
    dynamicCredentials.map((item) => normalizeIdentifier(item.identifier)),
  );
  return [
    ...dynamicCredentials,
    ...INITIAL_MOCK_CREDENTIALS.filter(
      (item) => !overridden.has(normalizeIdentifier(item.identifier)),
    ),
  ];
}

export function registerMockCredential(credential: MockAuthCredential): void {
  const normalized = normalizeIdentifier(credential.identifier);
  dynamicCredentials = [
    ...dynamicCredentials.filter((item) => normalizeIdentifier(item.identifier) !== normalized),
    credential,
  ];
}

export function resetMockCredentials(): void {
  dynamicCredentials = [];
}

/** Normalises NIC or institutional identifier strings without numeric coercion. */
export function normalizeIdentifier(value: string): string {
  return value.trim().toUpperCase();
}
