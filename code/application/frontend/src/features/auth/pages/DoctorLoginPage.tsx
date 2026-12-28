import { zodResolver } from '@hookform/resolvers/zod';
import { Stethoscope } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { NotificationBanner } from '@/components/common/NotificationBanner';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { ROLE_DEFINITIONS } from '@/constants/roles';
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

const DOCTOR_DEMO_ACCOUNTS = INITIAL_MOCK_CREDENTIALS.filter(
  (cred) => cred.portal === 'doctor',
).map((cred) => ({
  label: cred.displayLabel,
  identifier: cred.identifier,
  password: cred.password,
  note: cred.note,
}));

export function DoctorLoginPage() {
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
        portal: 'doctor',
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
      portalLabel="Doctor Portal"
      portalTone="info"
      portalIcon={<Stethoscope aria-hidden="true" className="size-3.5" />}
      title="Clinician Sign In"
      subtitle="Verified Pulse Care clinicians only. Sign in to review your assigned patients."
    >
      {locationState?.notice ? (
        <NotificationBanner
          severity="warning"
          title="Session notice"
          message={locationState.notice}
        />
      ) : null}

      <NotificationBanner
        severity="info"
        title="Verified clinician access"
        message="An NIC alone does not grant Doctor Portal access. Clinician accounts must be approved and verified by Pulse Care administration."
      />

      {devRoleSwitcherEnabled ? (
        <>
          <form
            onSubmit={(event) => void handleSubmit(onSubmit)(event)}
            noValidate
            className="space-y-4"
          >
            <AuthenticationError message={authError} />

            <FormField
              label="Clinician NIC number"
              required
              hint="12-digit or 9-digit + V/X format."
              error={errors.identifier?.message}
            >
              {(fieldProps) => (
                <Input
                  {...fieldProps}
                  {...register('identifier')}
                  autoComplete="username"
                  placeholder="e.g. 198200000021"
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
              size="md"
              loading={isSubmitting}
              className="w-full"
            >
              Sign in to Doctor Portal
            </Button>
          </form>

          <DemoCredentialsNotice
            accounts={DOCTOR_DEMO_ACCOUNTS}
            identifierLabel="Clinician NIC"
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
          message="Doctor sign-in is disabled in this production build until backend authentication is integrated."
        />
      )}

      <ForgotPasswordDialog
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        portalLabel="Doctor Portal"
      />
    </PortalLoginLayout>
  );
}
