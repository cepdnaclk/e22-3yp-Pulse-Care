import { zodResolver } from '@hookform/resolvers/zod';
import { HeartPulse, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { NotificationBanner } from '@/components/common/NotificationBanner';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { ROLE_DEFINITIONS } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { AuthenticationError } from '@/features/auth/components/AuthenticationError';
import { DemoCredentialsNotice } from '@/features/auth/components/DemoCredentialsNotice';
import { ForgotPasswordDialog } from '@/features/auth/components/ForgotPasswordDialog';
import { PasswordField } from '@/features/auth/components/PasswordField';
import { PortalLoginLayout } from '@/features/auth/components/PortalLoginLayout';
import { useSession } from '@/features/auth/hooks/useSession';
import { type NicLoginFormValues, nicLoginSchema } from '@/features/auth/validation';
import { INITIAL_MOCK_CREDENTIALS } from '@/mocks/authFixtures';
import { AuthServiceError } from '@/services/auth/authService';
import { resolveSafePostLoginRedirect } from '@/utils/safeRedirect';

interface LocationState {
  from?: string;
  notice?: string;
}

const PATIENT_DEMO_ACCOUNTS = INITIAL_MOCK_CREDENTIALS.filter(
  (cred) => cred.portal === 'patient',
).map((cred) => ({
  label: cred.displayLabel,
  identifier: cred.identifier,
  password: cred.password,
  note: cred.note,
}));

export function PatientLoginPage() {
  const { session, devRoleSwitcherEnabled, signInWithCredentials } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LocationState | null) ?? null;

  const [authError, setAuthError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<NicLoginFormValues>({
    resolver: zodResolver(nicLoginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  if (session) {
    return <Navigate to={ROLE_DEFINITIONS[session.role].homePath} replace />;
  }

  const onSubmit = async (values: NicLoginFormValues) => {
    setAuthError(null);
    try {
      const nextSession = await signInWithCredentials({
        portal: 'patient',
        identifier: values.identifier,
        password: values.password,
      });
      const target = resolveSafePostLoginRedirect(locationState?.from, nextSession.role);
      void navigate(target, { replace: true });
    } catch (error) {
      if (error instanceof AuthServiceError) {
        setAuthError(error.message);
      } else {
        setAuthError('Unable to sign in right now. Please try again.');
      }
    }
  };

  return (
    <PortalLoginLayout
      portalLabel="Patient Portal"
      portalTone="info"
      portalIcon={<HeartPulse aria-hidden="true" className="size-3.5" />}
      title="Patient Sign In"
      subtitle="Sign in with your NIC number to view your heart monitoring overview."
    >
      {locationState?.notice ? (
        <NotificationBanner
          severity="warning"
          title="Session notice"
          message={locationState.notice}
        />
      ) : null}

      {devRoleSwitcherEnabled ? (
        <>
          <form
            onSubmit={(event) => void handleSubmit(onSubmit)(event)}
            noValidate
            className="space-y-4"
          >
            <AuthenticationError message={authError} />

            <FormField
              label="NIC number"
              required
              hint="12-digit or 9-digit + V/X format (use a synthetic demo NIC below)."
              error={errors.identifier?.message}
            >
              {(fieldProps) => (
                <Input
                  {...fieldProps}
                  {...register('identifier')}
                  autoComplete="username"
                  placeholder="e.g. 195800000001"
                />
              )}
            </FormField>

            <FormField label="Password" required error={errors.password?.message}>
              {(fieldProps) => (
                <PasswordField
                  {...fieldProps}
                  {...register('password')}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                />
              )}
            </FormField>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="min-h-11 rounded-control px-2 text-sm font-medium text-primary hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              className="w-full"
            >
              Sign in to Patient Portal
            </Button>
          </form>

          <div className="rounded-control border border-border bg-surface-subtle p-4 text-center">
            <p className="text-sm text-fg-muted">Supporting a family member or patient?</p>
            <Link
              to={ROUTES.caregiverLogin}
              className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-control px-4 text-sm font-semibold text-primary hover:bg-primary-soft"
            >
              <UserRound aria-hidden="true" className="size-4" />
              <span>Access as a Caregiver</span>
            </Link>
          </div>

          <DemoCredentialsNotice
            accounts={PATIENT_DEMO_ACCOUNTS}
            identifierLabel="NIC"
            onFillCredentials={(identifier, password) => {
              setAuthError(null);
              setValue('identifier', identifier, { shouldValidate: true });
              setValue('password', password, { shouldValidate: true });
            }}
          />
        </>
      ) : (
        <NotificationBanner
          severity="info"
          title="Authentication not yet enabled"
          message="Patient sign-in is disabled in this production build until backend authentication is integrated."
        />
      )}

      <ForgotPasswordDialog
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        portalLabel="Patient Portal"
      />
    </PortalLoginLayout>
  );
}
