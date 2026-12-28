import { describe, expect, it } from 'vitest';
import { ROUTES } from '@/constants/routes';
import { resolveSafePostLoginRedirect } from './safeRedirect';

describe('resolveSafePostLoginRedirect', () => {
  it('allows internal paths within the authenticated role prefix', () => {
    expect(resolveSafePostLoginRedirect(ROUTES.patientCaregivers, 'patient')).toBe(
      ROUTES.patientCaregivers,
    );
    expect(resolveSafePostLoginRedirect(ROUTES.caregiverDashboard, 'caregiver')).toBe(
      ROUTES.caregiverDashboard,
    );
  });

  it('rejects external URLs, protocol-relative URLs, login paths, and cross-role paths', () => {
    expect(resolveSafePostLoginRedirect('https://evil.example/phish', 'patient')).toBe(
      ROUTES.patientDashboard,
    );
    expect(resolveSafePostLoginRedirect('//evil.example/phish', 'doctor')).toBe(
      ROUTES.doctorDashboard,
    );
    expect(resolveSafePostLoginRedirect(ROUTES.patientLogin, 'patient')).toBe(
      ROUTES.patientDashboard,
    );
    expect(resolveSafePostLoginRedirect(ROUTES.adminDashboard, 'patient')).toBe(
      ROUTES.patientDashboard,
    );
    expect(resolveSafePostLoginRedirect(ROUTES.patientDashboard, 'caregiver')).toBe(
      ROUTES.caregiverDashboard,
    );
  });
});
