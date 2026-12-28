import { zodResolver } from '@hookform/resolvers/zod';
import { Shield } from 'lucide-react';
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
import { PasswordField } from '@/features/auth/components/PasswordField';
import { PortalLoginLayout } from '@/features/auth/components/PortalLoginLayout';
import { useSession } from '@/features/auth/hooks/useSession';
import { type AdminLoginFormValues, adminLoginSchema } from '@/features/auth/validation';
import { INITIAL_MOCK_CREDENTIALS } from '@/mocks/authFixtures';
import { AuthServiceError } from '@/services/auth/authService';
import { resolveSafePostLoginRedirect } from '@/utils/safeRedirect';

interface LocationState {
  from?: string;
  notice?: string;
}

const ADMIN_DEMO_ACCOUNTS = INITIAL_MOCK_CREDENTIALS.filter((cred) => cred.portal === 'admin').map(
  (cred) => ({
    label: cred.displayLabel,
    identifier: cred.identifier,
    password: cred.password,
    note: cred.note,
  }),
);

export function AdminLoginPage() {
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
  } = useForm<AdminLoginFormValues>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  if (session) {
    return <Navigate to={ROLE_DEFINITIONS[session.role].homePath} replace />;
  }

  const onSubmit = async (values: AdminLoginFormValues) => {
    setAuthError(null);
    try {
      const nextSession = await signInWithCredentials({
        portal: 'admin',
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
      portalLabel="Administration Portal"
      portalTone="neutral"
      portalIcon={<Shield aria-hidden="true" className="size-3.5" />}
      title="Administrator Sign In"
      subtitle="Operational management of users, devices, and system associations."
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
        title="Administrative scope"
        message="Administrator accounts manage operations and device connectivity and do not have unrestricted access to clinical patient measurements."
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
              label="Administrator email or identifier"
              required
              error={errors.identifier?.message}
            >
              {(fieldProps) => (
                <Input
                  {...fieldProps}
                  {...register('identifier')}
                  autoComplete="username"
                  placeholder="e.g. admin.demo@pulsecare.local"
                />
              )}
            </FormField>

            <FormField label="Password" required error={errors.password?.message}>
              {(fieldProps) => (
                <PasswordField
                  {...fieldProps}
                  {...register('password')}
                  autoComplete="current-password"
                  placeholder="Enter administrator password"
                />
              )}
            </FormField>

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={isSubmitting}
              className="w-full"
            >
              Sign in to Administration Portal
            </Button>
          </form>

          <DemoCredentialsNotice
            accounts={ADMIN_DEMO_ACCOUNTS}
            identifierLabel="Identifier"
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
          message="Administrator sign-in is disabled in this production build until backend authentication is integrated."
        />
      )}
    </PortalLoginLayout>
  );
}
