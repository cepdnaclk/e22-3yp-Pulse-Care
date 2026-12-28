import type { MockScenarioId } from '@/mocks/scenarios';
import type { EntityId, UserRole } from '@/types';

/**
 * Central TanStack Query key factory.
 * Includes user ID, role, and active mock scenario so cache entries stay strictly
 * isolated across identities and demonstration scenarios.
 */
export const queryKeys = {
  patients: (role: UserRole, userId: EntityId, scenario: MockScenarioId) =>
    ['patients', role, userId, scenario] as const,
  adminPatientDirectory: (userId: EntityId, scenario: MockScenarioId) =>
    ['admin-patients', userId, scenario] as const,
  patientCaregivers: (
    patientId: EntityId,
    role: UserRole,
    userId: EntityId,
    scenario: MockScenarioId,
  ) => ['patient-caregivers', patientId, role, userId, scenario] as const,
  heartRate: (patientId: EntityId, role: UserRole, userId: EntityId, scenario: MockScenarioId) =>
    ['heart-rate', patientId, role, userId, scenario] as const,
  activity: (patientId: EntityId, role: UserRole, userId: EntityId, scenario: MockScenarioId) =>
    ['activity', patientId, role, userId, scenario] as const,
  ecgRecordings: (
    patientId: EntityId,
    role: UserRole,
    userId: EntityId,
    scenario: MockScenarioId,
  ) => ['ecg-recordings', patientId, role, userId, scenario] as const,
  deviceOverview: (
    patientId: EntityId,
    role: UserRole,
    userId: EntityId,
    scenario: MockScenarioId,
  ) => ['device-overview', patientId, role, userId, scenario] as const,
  bloodPressure: (
    patientId: EntityId,
    role: UserRole,
    userId: EntityId,
    scenario: MockScenarioId,
  ) => ['blood-pressure', patientId, role, userId, scenario] as const,
  notifications: (userId: EntityId, scenario: MockScenarioId) =>
    ['notifications', userId, scenario] as const,
  alerts: (role: UserRole, userId: EntityId, scenario: MockScenarioId) =>
    ['alerts', role, userId, scenario] as const,
  sosEvents: (role: UserRole, userId: EntityId, scenario: MockScenarioId) =>
    ['sos-events', role, userId, scenario] as const,
  devices: (role: UserRole, userId: EntityId, scenario: MockScenarioId) =>
    ['devices', role, userId, scenario] as const,
};
