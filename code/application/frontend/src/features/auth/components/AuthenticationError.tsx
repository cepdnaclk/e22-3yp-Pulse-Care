import { OctagonAlert } from 'lucide-react';
import { cn } from '@/utils/cn';

interface AuthenticationErrorProps {
  message: string | null | undefined;
  className?: string;
}

/** Accessible error alert displayed on portal authentication and activation forms. */
export function AuthenticationError({ message, className }: AuthenticationErrorProps) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-control border border-critical/30 bg-critical-soft p-3.5 text-sm text-fg',
        className,
      )}
    >
      <OctagonAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-critical" />
      <p>{message}</p>
    </div>
  );
}
