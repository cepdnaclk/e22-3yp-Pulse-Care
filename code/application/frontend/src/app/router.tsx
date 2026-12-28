import { lazy, Suspense } from 'react';
import { Navigate, type RouteObject } from 'react-router';
import { NotFoundPage } from '@/app/errors/NotFoundPage';
import { RouteErrorPage } from '@/app/errors/RouteErrorPage';
import { LoadingState } from '@/components/common/LoadingState';
import { ROUTES } from '@/constants/routes';
import { AdminOverviewPage } from '@/features/admin/pages/AdminOverviewPage';
import { RequireRole } from '@/features/auth/components/RequireRole';
import { RootRedirect } from '@/features/auth/components/RootRedirect';
import { AdminLoginPage } from '@/features/auth/pages/AdminLoginPage';
import { CaregiverActivatePage } from '@/features/auth/pages/CaregiverActivatePage';
import { CaregiverLoginPage } from '@/features/auth/pages/CaregiverLoginPage';
import { DoctorLoginPage } from '@/features/auth/pages/DoctorLoginPage';
import { PatientLoginPage } from '@/features/auth/pages/PatientLoginPage';
import { CaregiverOverviewPage } from '@/features/caregiver/pages/CaregiverOverviewPage';
import { DoctorOverviewPage } from '@/features/doctor/pages/DoctorOverviewPage';
import { PatientCaregiversPage } from '@/features/patient/pages/PatientCaregiversPage';
import { PatientOverviewPage } from '@/features/patient/pages/PatientOverviewPage';
import { DashboardLayout } from '@/layouts/DashboardLayout';

// Lazy-loaded and gated by `import.meta.env.DEV` so Vite omits dev tools from production bundles.
const DevUiShowcasePage = import.meta.env.DEV
  ? lazy(() => import('@/features/dev/pages/UiShowcasePage'))
  : null;

const DevRoleSwitcherPage = import.meta.env.DEV
  ? lazy(() => import('@/features/dev/pages/DevRoleSwitcherPage'))
  : null;

const devRoutes: RouteObject[] =
  DevUiShowcasePage && DevRoleSwitcherPage
    ? [
        {
          path: ROUTES.devUi,
          element: (
            <Suspense
              fallback={
                <div className="flex min-h-dvh items-center justify-center p-6">
                  <LoadingState label="Loading component preview..." />
                </div>
              }
            >
              <DevUiShowcasePage />
            </Suspense>
          ),
        },
        {
          path: ROUTES.devRoles,
          element: (
            <Suspense
              fallback={
                <div className="flex min-h-dvh items-center justify-center p-6">
                  <LoadingState label="Loading development role switcher..." />
                </div>
              }
            >
              <DevRoleSwitcherPage />
            </Suspense>
          ),
        },
      ]
    : [];

/**
 * Application route table.
 *
 * Three main portals (Patient + Caregiver sub-portal, Doctor, Administration) with
 * four independent role-protected areas.
 *
 * IMPORTANT: Although `/patient/caregiver/dashboard` lives under `/patient/...` in the
 * URL hierarchy, it is mounted as an independent sibling route with its own
 * `<RequireRole role="caregiver">` guard and NEVER inherits the patient-only guard.
 *
 * Legacy paths (`/login`, `/patient`, `/caregiver`, `/doctor`, `/admin`) safely redirect
 * to canonical portal destinations without bypassing authentication.
 */
export const routes: RouteObject[] = [
  {
    errorElement: <RouteErrorPage />,
    children: [
      // Root redirect and dedicated portal login / activation pages
      { path: ROUTES.root, element: <RootRedirect /> },
      { path: ROUTES.patientLogin, element: <PatientLoginPage /> },
      { path: ROUTES.caregiverLogin, element: <CaregiverLoginPage /> },
      { path: ROUTES.caregiverActivate, element: <CaregiverActivatePage /> },
      { path: ROUTES.doctorLogin, element: <DoctorLoginPage /> },
      { path: ROUTES.adminLogin, element: <AdminLoginPage /> },

      // Patient-protected routes (future: /patient/dashboard/history)
      {
        path: ROUTES.patientDashboard,
        element: (
          <RequireRole role="patient">
            <DashboardLayout />
          </RequireRole>
        ),
        children: [
          { index: true, element: <PatientOverviewPage /> },
          { path: 'caregivers', element: <PatientCaregiversPage /> },
        ],
      },

      // Caregiver-protected routes — independent of patient guard (future: /patient/caregiver/blood-pressure)
      {
        path: ROUTES.caregiverDashboard,
        element: (
          <RequireRole role="caregiver">
            <DashboardLayout />
          </RequireRole>
        ),
        children: [{ index: true, element: <CaregiverOverviewPage /> }],
      },

      // Doctor-protected routes (future: /doctor/patients, /doctor/patients/:patientId/monitoring)
      {
        path: ROUTES.doctorDashboard,
        element: (
          <RequireRole role="doctor">
            <DashboardLayout />
          </RequireRole>
        ),
        children: [{ index: true, element: <DoctorOverviewPage /> }],
      },

      // Administration-protected routes (future: /admin/users, /admin/devices)
      {
        path: ROUTES.adminDashboard,
        element: (
          <RequireRole role="admin">
            <DashboardLayout />
          </RequireRole>
        ),
        children: [{ index: true, element: <AdminOverviewPage /> }],
      },

      // Safe legacy Phase 1–2 URL compatibility redirects (auth still enforced on destination)
      { path: ROUTES.legacyLogin, element: <Navigate to={ROUTES.root} replace /> },
      { path: ROUTES.legacyPatient, element: <Navigate to={ROUTES.patientDashboard} replace /> },
      {
        path: ROUTES.legacyCaregiver,
        element: <Navigate to={ROUTES.caregiverDashboard} replace />,
      },
      { path: ROUTES.legacyDoctor, element: <Navigate to={ROUTES.doctorDashboard} replace /> },
      { path: ROUTES.legacyAdmin, element: <Navigate to={ROUTES.adminDashboard} replace /> },

      // Development-only tools
      ...devRoutes,

      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
