import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

interface ForgotPasswordDialogProps {
  open: boolean;
  onClose: () => void;
  portalLabel: string;
}

/**
 * Honest notice for "Forgot password" actions before backend integration.
 * Never claims to send a password reset email or SMS.
 */
export function ForgotPasswordDialog({ open, onClose, portalLabel }: ForgotPasswordDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Password recovery unavailable"
      description={`${portalLabel} — development build`}
      size="sm"
      footer={
        <Button variant="primary" onClick={onClose}>
          Understood
        </Button>
      }
    >
      <p className="text-sm leading-relaxed text-fg-muted">
        Real password recovery is not available in this frontend-only development build and will be
        enabled once the FastAPI authentication backend is integrated. No recovery email or SMS has
        been sent.
      </p>
    </Dialog>
  );
}
