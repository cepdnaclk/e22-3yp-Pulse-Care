import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, UserRound } from 'lucide-react';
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

const CAREGIVER_DEMO_ACCOUNTS = INITIAL_MOCK_CREDENTIALS.filter(
  (cred) => cred.portal === 'caregiver',
).map((cred) => ({
  label: cred.displayLabel,
  identifier: cred.identifier,
  password: cred.password,
  note: cred.note,
}));

export function CaregiverLoginPage() {
  const { session, devRoleSwitcherEnabled, signInWithCredentials } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LocationState | null) ?? null;

  const [authError, setAuthError] = useState<string | null>(null);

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
        portal: 'caregiver',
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
      portalLabel="Patient Portal · Caregiver Access"
      portalTone="info"
      portalIcon={<UserRound aria-hidden="true" className="size-3.5" />}
      title="Caregiver Access"
      subtitle="Sign in with your own caregiver NIC and password to support an authorised patient."
      backLink={{ to: ROUTES.patientLogin, label: 'Back to Patient Portal sign in' }}
    >
      {locationState?.notice ? (
        <NotificationBanner
          severity="warning"
          title="Access update"
          message={locationState.notice}
        />
      ) : null}

      <NotificationBanner
        severity="info"
        title="Authorised caregiver association required"
        message="Use your own caregiver credentials — never the patient's credentials. Access requires an active invitation or authorisation from a registered patient."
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
              label="Caregiver NIC number"
              required
              hint="Enter your own synthetic caregiver NIC (not the patient's NIC)."
              error={errors.identifier?.message}
            >
              {(fieldProps) => (
                <Input
                  {...fieldProps}
                  {...register('identifier')}
                  autoComplete="username"
                  placeholder="e.g. 196100000011"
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

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              className="w-full"
            >
              Sign in as Caregiver
            </Button>
          </form>

          <div className="rounded-control border border-border bg-surface-subtle p-4 text-center">
            <p className="text-sm text-fg-muted">Received a caregiver invitation from a patient?</p>
            <Link
              to={ROUTES.caregiverActivate}
              className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-control px-4 text-sm font-semibold text-primary hover:bg-primary-soft"
            >
              <KeyRound aria-hidden="true" className="size-4" />
              <span>Activate caregiver invitation</span>
            </Link>
          </div>

          <DemoCredentialsNotice
            accounts={CAREGIVER_DEMO_ACCOUNTS}
            identifierLabel="Caregiver NIC"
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
          message="Caregiver sign-in is disabled in this production build until backend authentication is integrated."
        />
      )}
    </PortalLoginLayout>
  );
}
