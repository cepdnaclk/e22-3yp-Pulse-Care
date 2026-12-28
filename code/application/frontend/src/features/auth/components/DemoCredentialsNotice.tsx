import { FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export interface DemoAccountHint {
  label: string;
  identifier: string;
  password: string;
  note?: string;
}

interface DemoCredentialsNoticeProps {
  accounts: DemoAccountHint[];
  identifierLabel: string;
  onFillCredentials?: (identifier: string, password: string) => void;
}

/**
 * Displays explicitly fictional development credentials so evaluators and teammates
 * can test portal authentication without entering real NIC numbers or passwords.
 */
export function DemoCredentialsNotice({
  accounts,
  identifierLabel,
  onFillCredentials,
}: DemoCredentialsNoticeProps) {
  return (
    <aside
      aria-label="Synthetic demonstration credentials"
      className="space-y-3 rounded-control border border-border bg-surface-subtle p-4 text-xs text-fg-muted"
    >
      <div className="flex items-center gap-2 font-semibold text-fg">
        <FlaskConical aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <span>Synthetic demo credentials (development only)</span>
      </div>
      <p>
        Do not enter real NIC numbers or personal passwords. Use one of these fictional accounts:
      </p>
      <ul className="space-y-2">
        {accounts.map((account) => (
          <li
            key={account.identifier}
            className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface px-3 py-2"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-fg">{account.label}</p>
              <p className="break-all text-fg-muted">
                {identifierLabel}: <code className="font-mono text-fg">{account.identifier}</code> ·
                Password: <code className="font-mono text-fg">{account.password}</code>
              </p>
              {account.note ? <p className="text-fg-muted">{account.note}</p> : null}
            </div>
            {onFillCredentials ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onFillCredentials(account.identifier, account.password)}
              >
                Use demo
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </aside>
  );
}
