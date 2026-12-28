import {
  ArrowLeft,
  ChevronRight,
  HeartPulse,
  Settings,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BrandMark } from '@/components/common/BrandMark';
import { DevelopmentBanner } from '@/components/common/DevelopmentBanner';
import { NotificationBanner } from '@/components/common/NotificationBanner';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ROLE_DEFINITIONS, USER_ROLES } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { AuthenticationError } from '@/features/auth/components/AuthenticationError';
import { useSession } from '@/features/auth/hooks/useSession';
import { MOCK_USERS } from '@/mocks/users';
import { AuthServiceError, mockAuthService } from '@/services/auth/authService';
import type { UserRole } from '@/types';

const ROLE_ICONS: Record<UserRole, LucideIcon> = {
  patient: HeartPulse,
  caregiver: UserRound,
  doctor: Stethoscope,
  admin: Settings,
};

/**
 * Development-only quick role switcher (`/dev/roles`).
 * Excluded from production builds via `import.meta.env.DEV` in `src/app/router.tsx`.
 * Still enforces account-status, doctor verification, and active caregiver association checks.
 */
export default function DevRoleSwitcherPage() {
  const { devRoleSwitcherEnabled, signInAsRole } = useSession();
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSelectRole = (role: UserRole) => {
    setErrorMessage(null);
    try {
      // Pre-validate so any failure (e.g. revoked caregiver association) reports a clear reason.
      mockAuthService.createRoleSwitchSession(role, {
        allowDevRoleSwitcher: devRoleSwitcherEnabled,
      });
      const next = signInAsRole(role);
      if (next) {
        void navigate(ROLE_DEFINITIONS[role].homePath, { replace: true });
      }
    } catch (error) {
      if (error instanceof AuthServiceError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Could not switch to the selected role.');
      }
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <DevelopmentBanner />
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg space-y-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <BrandMark />
            <StatusBadge tone="warning">Development-only tool</StatusBadge>
          </div>

          <Card className="space-y-5 p-5 sm:p-7">
            <header className="space-y-1 text-center">
              <h1 className="text-2xl font-semibold tracking-tight text-fg">
                Development Role Switcher
              </h1>
              <p className="text-sm text-fg-muted">
                Quick navigation helper for local development. Excluded from production builds.
              </p>
            </header>

            <NotificationBanner
              severity="warning"
              title="Enforces real portal rules"
              message="Quick switching still validates account status, doctor verification, and active caregiver associations. Use the portal login pages to test credentials."
            />

            <AuthenticationError message={errorMessage} />

            {devRoleSwitcherEnabled ? (
              <ul className="space-y-2.5">
                {USER_ROLES.map((role) => {
                  const definition = ROLE_DEFINITIONS[role];
                  const Icon = ROLE_ICONS[role];
                  return (
                    <li key={role}>
                      <button
                        type="button"
                        onClick={() => handleSelectRole(role)}
                        className="group flex min-h-16 w-full items-center gap-3.5 rounded-control border border-border bg-surface p-3.5 text-left transition-colors hover:border-primary/50 hover:bg-primary-soft/60"
                      >
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                          <Icon aria-hidden="true" className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-semibold text-fg">{definition.label}</span>
                            <span className="text-xs font-medium text-fg-muted">
                              {MOCK_USERS[role].fullName}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-sm text-fg-muted">
                            {definition.description}
                          </span>
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          className="size-5 shrink-0 text-fg-muted group-hover:text-primary"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <NotificationBanner
                severity="info"
                title="Role switching disabled"
                message="Development role switching is disabled in this configuration."
              />
            )}

            <div className="border-t border-border pt-4 text-center">
              <Link
                to={ROUTES.root}
                className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-fg-muted hover:bg-background hover:text-fg"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                <span>Return to Pulse Care</span>
              </Link>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
