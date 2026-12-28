import { env } from '@/config/env';
import { getAllMockCredentials, normalizeIdentifier } from '@/mocks/authFixtures';
import { MOCK_DOCTORS } from '@/mocks/dataset';
import {
  findEffectiveUserById,
  getActiveAssociationsForCaregiverUser,
} from '@/mocks/relationshipsStore';
import { MOCK_USERS } from '@/mocks/users';
import type {
  AuthErrorCode,
  PortalCredentialsInput,
  PortalType,
  Session,
  SessionValidationResult,
  UserRole,
} from '@/types';

export class AuthServiceError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = 'AuthServiceError';
    this.code = code;
  }
}

export interface AuthService {
  authenticate: (
    input: PortalCredentialsInput,
    options?: { allowMockAuth?: boolean },
  ) => Promise<Session>;
  validateSession: (
    session: Session | null,
    options?: { allowMockAuth?: boolean },
  ) => SessionValidationResult;
  createRoleSwitchSession: (
    role: UserRole,
    options?: { allowDevRoleSwitcher?: boolean },
  ) => Session;
  logout: () => Promise<void>;
}

const ROLE_TO_PORTAL: Record<UserRole, PortalType> = {
  patient: 'patient',
  caregiver: 'caregiver',
  doctor: 'doctor',
  admin: 'admin',
};

const PORTAL_LABELS: Record<PortalType, string> = {
  patient: 'Patient Portal',
  caregiver: 'Caregiver Access',
  doctor: 'Doctor Portal',
  admin: 'Administration Portal',
};

function validateAccountAccess(userId: string, expectedRole: UserRole): SessionValidationResult {
  const user = findEffectiveUserById(userId);
  if (!user || user.role !== expectedRole) {
    return {
      valid: false,
      reason: 'INVALID_CREDENTIALS',
      message: 'This account could not be verified.',
    };
  }

  if (user.accountStatus === 'inactive') {
    return {
      valid: false,
      reason: 'ACCOUNT_INACTIVE',
      message:
        'This account is currently deactivated. Contact Pulse Care administration for assistance.',
    };
  }

  if (user.accountStatus === 'pending_activation') {
    if (user.role === 'caregiver') {
      return {
        valid: false,
        reason: 'NO_ACTIVE_CAREGIVER_ASSOCIATION',
        message:
          'Your caregiver invitation has not been activated yet. Complete invitation activation before signing in.',
      };
    }
    return {
      valid: false,
      reason: 'ACCOUNT_INACTIVE',
      message: 'This account is pending activation and cannot sign in yet.',
    };
  }

  if (user.role === 'doctor') {
    const doctor = MOCK_DOCTORS.find((item) => item.userId === user.id);
    if (!doctor || doctor.verificationStatus !== 'verified') {
      return {
        valid: false,
        reason: 'DOCTOR_UNVERIFIED',
        message:
          'Doctor Portal access requires an approved and verified clinician account. Your account is pending verification.',
      };
    }
  }

  if (user.role === 'caregiver') {
    const activeAssociations = getActiveAssociationsForCaregiverUser(user.id);
    if (activeAssociations.length === 0) {
      return {
        valid: false,
        reason: 'NO_ACTIVE_CAREGIVER_ASSOCIATION',
        message:
          'Caregiver access requires an active association with at least one registered patient. No active patient association was found for this account.',
      };
    }
  }

  return { valid: true };
}

/**
 * Frontend-only mock authentication service designed around a typed contract
 * that can later be wired directly to FastAPI authentication endpoints.
 *
 * SECURITY NOTE: Mock authentication is NOT a production security boundary.
 * Real credential verification, session tokens, and role/relationship authorisation
 * must be enforced by the backend.
 */
export const mockAuthService: AuthService = {
  authenticate(input, options) {
    return Promise.resolve().then(() => {
      const allowMockAuth = options?.allowMockAuth ?? env.enableDevRoleSwitcher;
      if (!allowMockAuth) {
        throw new AuthServiceError(
          'AUTH_DISABLED',
          'Mock sign-in is disabled in this build. Real authentication will be provided by the backend.',
        );
      }

      const normalizedIdentifier = normalizeIdentifier(input.identifier);
      const matchingAccount = getAllMockCredentials().find(
        (cred) => normalizeIdentifier(cred.identifier) === normalizedIdentifier,
      );

      if (
        !matchingAccount ||
        matchingAccount.password === '' ||
        matchingAccount.password !== input.password
      ) {
        throw new AuthServiceError(
          'INVALID_CREDENTIALS',
          'The identifier or password you entered is incorrect.',
        );
      }

      if (matchingAccount.portal !== input.portal) {
        throw new AuthServiceError(
          'WRONG_PORTAL',
          `This account cannot sign in through the ${PORTAL_LABELS[input.portal]}. Please use the ${PORTAL_LABELS[matchingAccount.portal]}.`,
        );
      }

      const validation = validateAccountAccess(matchingAccount.userId, matchingAccount.role);
      if (!validation.valid) {
        throw new AuthServiceError(
          validation.reason ?? 'ACCOUNT_INACTIVE',
          validation.message ?? 'This account is not authorised to sign in.',
        );
      }

      const user = findEffectiveUserById(matchingAccount.userId);
      if (!user) {
        throw new AuthServiceError('INVALID_CREDENTIALS', 'Account record could not be loaded.');
      }

      return {
        userId: user.id,
        role: user.role,
        portal: matchingAccount.portal,
        displayName: user.fullName,
        isDevelopmentSession: true,
      };
    });
  },

  validateSession(session, options) {
    const allowMockAuth = options?.allowMockAuth ?? env.enableDevRoleSwitcher;
    if (!session) {
      return { valid: false, reason: 'INVALID_CREDENTIALS', message: 'Not signed in.' };
    }

    if (session.isDevelopmentSession && !allowMockAuth) {
      return {
        valid: false,
        reason: 'AUTH_DISABLED',
        message: 'Development sessions are disabled in this build.',
      };
    }

    return validateAccountAccess(session.userId, session.role);
  },

  createRoleSwitchSession(role, options) {
    const allowDevRoleSwitcher = options?.allowDevRoleSwitcher ?? env.enableDevRoleSwitcher;
    if (!allowDevRoleSwitcher) {
      throw new AuthServiceError(
        'AUTH_DISABLED',
        'Development role switching is disabled in this build.',
      );
    }

    const user = MOCK_USERS[role];
    const validation = validateAccountAccess(user.id, role);
    if (!validation.valid) {
      throw new AuthServiceError(
        validation.reason ?? 'ACCOUNT_INACTIVE',
        validation.message ?? 'Cannot switch to this role because access requirements are not met.',
      );
    }

    return {
      userId: user.id,
      role,
      portal: ROLE_TO_PORTAL[role],
      displayName: user.fullName,
      isDevelopmentSession: true,
    };
  },

  logout() {
    // Future FastAPI integration will call POST /auth/logout here.
    return Promise.resolve();
  },
};
