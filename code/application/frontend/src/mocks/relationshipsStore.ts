import {
  getAllMockCredentials,
  normalizeIdentifier,
  registerMockCredential,
  resetMockCredentials,
} from '@/mocks/authFixtures';
import { MOCK_ALL_USERS } from '@/mocks/users';
import type {
  ActivateCaregiverInvitationInput,
  CreateCaregiverInvitationInput,
  EntityId,
  PatientCaregiverAssociation,
  User,
} from '@/types';

/**
 * Authoritative in-memory store for synthetic patient–caregiver relationships
 * and dynamically invited/activated caregiver accounts during development.
 *
 * IMPORTANT (NON-PERSISTENT MOCK DATA):
 * All synthetic caregiver invitations, activations, dynamic caregiver accounts,
 * and revocations are stored strictly in-memory for the current browser session
 * runtime and are NOT persistent across page reloads. Reloading the page resets
 * this store to `INITIAL_ASSOCIATIONS` and `INITIAL_MOCK_CREDENTIALS`.
 */
export type RelationshipStoreErrorCode = 'IDENTIFIER_CONFLICT';

export class RelationshipStoreError extends Error {
  readonly code: RelationshipStoreErrorCode;

  constructor(code: RelationshipStoreErrorCode, message: string) {
    super(message);
    this.name = 'RelationshipStoreError';
    this.code = code;
  }
}

const INITIAL_ASSOCIATIONS: readonly PatientCaregiverAssociation[] = [
  {
    id: 'assoc-001',
    patientId: 'pat-001',
    caregiverId: 'cg-001',
    caregiverUserId: 'usr-caregiver-001',
    caregiverName: 'Kamala Jayasinghe',
    relationshipDescription: 'Spouse',
    status: 'active',
    invitedAt: '2026-11-02T09:30:00+05:30',
    activatedAt: '2026-11-02T10:00:00+05:30',
    revokedAt: null,
    invitationCode: null,
  },
  {
    id: 'assoc-002',
    patientId: 'pat-002',
    caregiverId: 'cg-002',
    caregiverUserId: 'usr-caregiver-002',
    caregiverName: 'Dilshan Perera',
    relationshipDescription: 'Son',
    status: 'active',
    invitedAt: '2026-11-12T10:45:00+05:30',
    activatedAt: '2026-11-12T11:15:00+05:30',
    revokedAt: null,
    invitationCode: null,
  },
  {
    id: 'assoc-003',
    patientId: 'pat-001',
    caregiverId: 'cg-003',
    caregiverUserId: 'usr-caregiver-003',
    caregiverName: 'Sanduni Jayasinghe',
    relationshipDescription: 'Daughter',
    status: 'pending',
    invitedAt: '2026-12-27T15:00:00+05:30',
    activatedAt: null,
    revokedAt: null,
    invitationCode: 'PC-INV-2026-SANDUNI',
  },
  {
    id: 'assoc-004',
    patientId: 'pat-002',
    caregiverId: 'cg-004',
    caregiverUserId: 'usr-caregiver-004',
    caregiverName: 'Kasun Silva',
    relationshipDescription: 'Nephew',
    status: 'revoked',
    invitedAt: '2026-11-15T09:00:00+05:30',
    activatedAt: '2026-11-15T09:30:00+05:30',
    revokedAt: '2026-12-20T14:00:00+05:30',
    invitationCode: null,
  },
];

type Listener = () => void;

let associations: PatientCaregiverAssociation[] = INITIAL_ASSOCIATIONS.map((item) => ({ ...item }));
let dynamicUsers: User[] = [];
let accountStatusOverrides: Record<EntityId, User['accountStatus']> = {};
let sequenceCounter = 100;
let relationshipsVersion = 0;
const listeners = new Set<Listener>();

function notify(): void {
  relationshipsVersion += 1;
  for (const listener of listeners) {
    listener();
  }
}

export function getRelationshipsVersion(): number {
  return relationshipsVersion;
}

export function subscribeRelationships(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetRelationshipsStore(): void {
  associations = INITIAL_ASSOCIATIONS.map((item) => ({ ...item }));
  dynamicUsers = [];
  accountStatusOverrides = {};
  sequenceCounter = 100;
  resetMockCredentials();
  notify();
}

export function getEffectiveMockUsers(): User[] {
  return [...MOCK_ALL_USERS, ...dynamicUsers].map((user) => ({
    ...user,
    accountStatus: accountStatusOverrides[user.id] ?? user.accountStatus,
  }));
}

export function findEffectiveUserById(userId: EntityId): User | undefined {
  return getEffectiveMockUsers().find((user) => user.id === userId);
}

export function getAllAssociations(): PatientCaregiverAssociation[] {
  return associations.map((item) => ({ ...item }));
}

export function getAssociationsForPatient(patientId: EntityId): PatientCaregiverAssociation[] {
  return associations.filter((item) => item.patientId === patientId).map((item) => ({ ...item }));
}

export function getActiveAssociationsForCaregiverUser(
  caregiverUserId: EntityId,
): PatientCaregiverAssociation[] {
  return associations
    .filter((item) => item.caregiverUserId === caregiverUserId && item.status === 'active')
    .map((item) => ({ ...item }));
}

export function getActiveCaregiverIdsForPatient(patientId: EntityId): EntityId[] {
  return associations
    .filter((item) => item.patientId === patientId && item.status === 'active')
    .map((item) => item.caregiverId);
}

/**
 * Initiates a synthetic, development-only caregiver invitation.
 * Does NOT send real emails or SMS messages, and stores changes in-memory only
 * (not persistent across page reloads).
 *
 * - Rejects identifiers already belonging to a non-caregiver account (patient, doctor, admin).
 * - Preserves existing caregiver account records and credentials when inviting an existing caregiver.
 */
export function createCaregiverInvitationRecord(
  patientId: EntityId,
  input: CreateCaregiverInvitationInput,
): PatientCaregiverAssociation {
  const normalizedNic = normalizeIdentifier(input.caregiverNic);
  const existingCredential = getAllMockCredentials().find(
    (item) => normalizeIdentifier(item.identifier) === normalizedNic,
  );
  const conflictingNonCaregiverUser = getEffectiveMockUsers().find(
    (user) => user.role !== 'caregiver' && normalizeIdentifier(user.email) === normalizedNic,
  );

  if (
    (existingCredential && existingCredential.role !== 'caregiver') ||
    conflictingNonCaregiverUser
  ) {
    throw new RelationshipStoreError(
      'IDENTIFIER_CONFLICT',
      'This identifier belongs to a non-caregiver account and cannot be invited as a caregiver.',
    );
  }

  sequenceCounter += 1;
  const nowIso = new Date().toISOString();

  let caregiverUserId: EntityId;
  let caregiverId: EntityId;

  if (existingCredential) {
    // Reuse the existing caregiver identity without modifying their user record or credentials.
    caregiverUserId = existingCredential.userId;
    const existingAssoc = associations.find((item) => item.caregiverUserId === caregiverUserId);
    caregiverId = existingAssoc?.caregiverId ?? `cg-dyn-${sequenceCounter}`;
  } else {
    caregiverUserId = `usr-caregiver-dyn-${sequenceCounter}`;
    caregiverId = `cg-dyn-${sequenceCounter}`;
    dynamicUsers = [
      ...dynamicUsers,
      {
        id: caregiverUserId,
        role: 'caregiver',
        fullName: input.caregiverName.trim(),
        email: `caregiver.${sequenceCounter}.demo@example.com`,
        phoneNumber: null,
        accountStatus: 'pending_activation',
        timeZone: 'Asia/Colombo',
        createdAt: nowIso,
        lastLoginAt: null,
      },
    ];
    registerMockCredential({
      userId: caregiverUserId,
      role: 'caregiver',
      portal: 'caregiver',
      identifier: normalizedNic,
      // Temporary placeholder until the caregiver sets a password during activation.
      password: '',
      displayLabel: `${input.caregiverName.trim()} (Invited caregiver)`,
    });
  }

  const invitationCode = `PC-INV-2026-${sequenceCounter}`;
  const created: PatientCaregiverAssociation = {
    id: `assoc-${sequenceCounter}`,
    patientId,
    caregiverId,
    caregiverUserId,
    caregiverName: input.caregiverName.trim(),
    relationshipDescription: input.relationshipDescription.trim(),
    status: 'pending',
    invitedAt: nowIso,
    activatedAt: null,
    revokedAt: null,
    invitationCode,
  };

  associations = [created, ...associations];
  notify();
  return { ...created };
}

/**
 * Activates a pending synthetic caregiver invitation using the invitation code and NIC.
 *
 * - Stored in-memory only (not persistent across page reloads).
 * - Sets the initial password only for accounts that are pending initial activation
 *   or have no password yet. Existing active caregivers keep their current credentials.
 */
export function activateCaregiverInvitationRecord(
  input: ActivateCaregiverInvitationInput,
): PatientCaregiverAssociation | null {
  const normalizedCode = input.invitationCode.trim().toUpperCase();
  const normalizedNic = normalizeIdentifier(input.caregiverNic);

  const index = associations.findIndex(
    (item) =>
      item.status === 'pending' &&
      item.invitationCode !== null &&
      item.invitationCode.toUpperCase() === normalizedCode,
  );

  if (index === -1) return null;

  const target = associations[index];
  if (!target) return null;

  // Verify the synthetic NIC matches the invited caregiver identity.
  const matchingCredential = getAllMockCredentials().find(
    (cred) => cred.userId === target.caregiverUserId && cred.role === 'caregiver',
  );
  if (!matchingCredential || normalizeIdentifier(matchingCredential.identifier) !== normalizedNic) {
    return null;
  }

  const existingUser = findEffectiveUserById(target.caregiverUserId);
  if (!existingUser || existingUser.accountStatus === 'inactive') {
    return null;
  }

  const nowIso = new Date().toISOString();
  const activated: PatientCaregiverAssociation = {
    ...target,
    status: 'active',
    activatedAt: nowIso,
    invitationCode: null,
  };

  associations = associations.map((item, idx) => (idx === index ? activated : item));

  // Only establish a password during first-time account activation; never overwrite
  // an existing active caregiver's current credentials.
  const isInitialAccountActivation =
    existingUser.accountStatus === 'pending_activation' || matchingCredential.password === '';

  if (isInitialAccountActivation) {
    accountStatusOverrides = {
      ...accountStatusOverrides,
      [target.caregiverUserId]: 'active',
    };

    // Store the chosen mock password in-memory (never in browser storage) so sign-in works.
    registerMockCredential({
      ...matchingCredential,
      password: input.password,
    });
  }

  notify();
  return { ...activated };
}

/**
 * Revokes a caregiver association in-memory (not persistent across page reloads).
 * Immediately removes caregiver authorisation for the patient, including during an
 * existing caregiver session.
 */
export function revokeCaregiverAssociationRecord(
  associationId: EntityId,
  patientId: EntityId,
): PatientCaregiverAssociation | null {
  const index = associations.findIndex(
    (item) => item.id === associationId && item.patientId === patientId,
  );
  if (index === -1) return null;

  const target = associations[index];
  if (!target) return null;

  const revoked: PatientCaregiverAssociation = {
    ...target,
    status: 'revoked',
    revokedAt: new Date().toISOString(),
    invitationCode: null,
  };

  associations = associations.map((item, idx) => (idx === index ? revoked : item));
  notify();
  return { ...revoked };
}
