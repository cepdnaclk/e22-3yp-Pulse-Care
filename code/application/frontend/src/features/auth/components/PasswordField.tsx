import { Eye, EyeOff } from 'lucide-react';
import { type InputHTMLAttributes, type Ref, useState } from 'react';
import { cn } from '@/utils/cn';

export interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  ref?: Ref<HTMLInputElement>;
  invalid?: boolean;
}

/**
 * Accessible password input with a 44×44 touch-friendly show/hide toggle button.
 */
export function PasswordField({ invalid = false, className, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        type={visible ? 'text' : 'password'}
        aria-invalid={invalid || undefined}
        className={cn(
          'min-h-11 w-full rounded-control border bg-surface py-2.5 pr-12 pl-3.5 text-base text-fg transition-colors placeholder:text-fg-muted/80 disabled:cursor-not-allowed disabled:bg-background disabled:opacity-60',
          invalid
            ? 'border-critical focus-visible:outline-critical'
            : 'border-input-border hover:border-fg-muted',
          className,
        )}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-control text-fg-muted hover:bg-background hover:text-fg"
      >
        {visible ? (
          <EyeOff aria-hidden="true" className="size-4" />
        ) : (
          <Eye aria-hidden="true" className="size-4" />
        )}
      </button>
    </div>
  );
}
