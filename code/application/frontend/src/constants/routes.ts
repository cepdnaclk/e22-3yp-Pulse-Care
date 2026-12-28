/**
 * Central canonical route path definitions.
 * Use these constants instead of string literals so route changes stay consistent.
 */
export const ROUTES = {
  root: '/',

  // Public portal login & activation routes
  patientLogin: '/patient/login',
  caregiverLogin: '/patient/caregiver/login',
  caregiverActivate: '/patient/caregiver/activate',
  doctorLogin: '/doctor/login',
  adminLogin: '/admin/login',

  // Protected dashboard routes
  patientDashboard: '/patient/dashboard',
  patientCaregivers: '/patient/dashboard/caregivers',
  caregiverDashboard: '/patient/caregiver/dashboard',
  doctorDashboard: '/doctor/dashboard',
  adminDashboard: '/admin/dashboard',

  // Legacy Phase 1–2 compatibility routes (redirected safely in router.tsx)
  legacyLogin: '/login',
  legacyPatient: '/patient',
  legacyCaregiver: '/caregiver',
  legacyDoctor: '/doctor',
  legacyAdmin: '/admin',

  // Development-only routes (excluded from production builds via import.meta.env.DEV)
  devUi: '/dev/ui',
  devRoles: '/dev/roles',
} as const;

/**
 * Route paths prepared for upcoming phases (not mounted as navigation links yet).
 */
export const PLANNED_ROUTES = {
  patientHistory: '/patient/dashboard/history',
  caregiverBloodPressure: '/patient/caregiver/blood-pressure',
  doctorPatients: '/doctor/patients',
  doctorPatientMonitoring: '/doctor/patients/:patientId/monitoring',
  adminUsers: '/admin/users',
  adminDevices: '/admin/devices',
} as const;

export type AppRoutePath = (typeof ROUTES)[keyof typeof ROUTES];
