import {
  Activity,
  HeartPulse,
  LayoutDashboard,
  type LucideIcon,
  UserCheck,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import type { UserRole } from '@/types';

export interface NavigationItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

/**
 * Navigation entries per role. Only implemented, functional routes are listed here;
 * additional routes from `PLANNED_ROUTES` will be added as each dashboard phase lands.
 */
export const NAVIGATION_BY_ROLE: Record<UserRole, NavigationItem[]> = {
  patient: [
    { label: 'My health', path: ROUTES.patientDashboard, icon: HeartPulse },
    { label: 'Caregivers', path: ROUTES.patientCaregivers, icon: UserCheck },
  ],
  caregiver: [{ label: 'Overview', path: ROUTES.caregiverDashboard, icon: Activity }],
  doctor: [{ label: 'Patients', path: ROUTES.doctorDashboard, icon: Users }],
  admin: [{ label: 'System overview', path: ROUTES.adminDashboard, icon: LayoutDashboard }],
};
