import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BrandMark } from '@/components/common/BrandMark';
import { DevelopmentBanner } from '@/components/common/DevelopmentBanner';
import { OfflineBanner } from '@/components/common/OfflineBanner';
import { Card } from '@/components/ui/Card';
import { StatusBadge, type StatusTone } from '@/components/ui/StatusBadge';
import { useSession } from '@/features/auth/hooks/useSession';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

interface PortalLoginLayoutProps {
  portalLabel: string;
  portalTone?: StatusTone;
  portalIcon: ReactNode;
  title: string;
  subtitle: string;
  backLink?: { to: string; label: string };
  children: ReactNode;
}

/**
 * Shared, accessible layout wrapper for the four distinct portal authentication
 * experiences. Keeps Pulse Care visual cohesion while allowing distinct portal identity.
 */
export function PortalLoginLayout({
  portalLabel,
  portalTone = 'info',
  portalIcon,
  title,
  subtitle,
  backLink,
  children,
}: PortalLoginLayoutProps) {
  const { devRoleSwitcherEnabled } = useSession();
  const isOnline = useOnlineStatus();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {devRoleSwitcherEnabled ? <DevelopmentBanner /> : null}
      {!isOnline ? <OfflineBanner /> : null}

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-lg space-y-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <BrandMark subtitle="Smart Post-Discharge Cardiac Monitoring" />
            <StatusBadge tone={portalTone} icon={portalIcon}>
              {portalLabel}
            </StatusBadge>
          </div>

          <Card className="space-y-6 p-5 sm:p-8">
            <header className="space-y-1.5 text-center">
              <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{title}</h1>
              <p className="text-sm text-fg-muted sm:text-base">{subtitle}</p>
            </header>

            {children}

            {backLink ? (
              <div className="border-t border-border pt-4 text-center">
                <Link
                  to={backLink.to}
                  className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-background hover:text-fg"
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  <span>{backLink.label}</span>
                </Link>
              </div>
            ) : null}
          </Card>

          <p className="mx-auto max-w-md text-center text-xs leading-relaxed text-fg-muted">
            Pulse Care is a University of Peradeniya engineering research prototype and does not
            provide medical advice. In an emergency, contact your local emergency services.
          </p>
        </div>
      </main>
    </div>
  );
}
