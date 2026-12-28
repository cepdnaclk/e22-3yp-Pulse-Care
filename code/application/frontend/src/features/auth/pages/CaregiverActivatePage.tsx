import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { NotificationBanner } from '@/components/common/NotificationBanner';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { ROUTES } from '@/constants/routes';
import { AuthenticationError } from '@/features/auth/components/AuthenticationError';
import { PasswordField } from '@/features/auth/components/PasswordField';
import { PortalLoginLayout } from '@/features/auth/components/PortalLoginLayout';
import { useSession } from '@/features/auth/hooks/useSession';
import {
  type CaregiverActivationFormValues,
  caregiverActivationSchema,
} from '@/features/auth/validation';
import { ApiError } from '@/services/api/httpClient';
import { activateCaregiverInvitation } from '@/services/api/relationshipsService';
import type { PatientCaregiverAssociation } from '@/types';

/**
 * Minimal development-only caregiver invitation activation flow.
 * Does NOT send real emails or SMS messages; validates against synthetic invitation fixtures.
 */
export function CaregiverActivatePage() {
  const { devRoleSwitcherEnabled } = useSession();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activatedAssoc, setActivatedAssoc] = useState<PatientCaregiverAssociation | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CaregiverActivationFormValues>({
    resolver: zodResolver(caregiverActivationSchema),
    defaultValues: {
      invitationCode: '',
      caregiverNic: '',
      password: '',
    },
  });

  const onSubmit = async (values: CaregiverActivationFormValues) => {
    setErrorMessage(null);
    try {
      const association = await activateCaregiverInvitation(values, {
        allowMockAuth: devRoleSwitcherEnabled,
      });
      setActivatedAssoc(association);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Could not activate the invitation. Please verify your details.');
      }
    }
  };

  return (
    <PortalLoginLayout
      portalLabel="Patient Portal · Caregiver Activation"
      portalTone="info"
      portalIcon={<KeyRound aria-hidden="true" className="size-3.5" />}
      title="Activate Caregiver Access"
      subtitle="Complete a patient-initiated caregiver invitation using your invitation code and NIC."
      backLink={{ to: ROUTES.caregiverLogin, label: 'Back to Caregiver Sign In' }}
    >
      {!devRoleSwitcherEnabled ? (
        <NotificationBanner
          severity="info"
          title="Invitation activation unavailable"
          message="Synthetic invitation activation is disabled in ordinary production builds until backend integration."
        />
      ) : activatedAssoc ? (
        <div className="space-y-4">
          <NotificationBanner
            severity="success"
            title="Caregiver invitation activated (synthetic demo)"
            message={`${activatedAssoc.caregiverName} now has an active caregiver association (${activatedAssoc.relationshipDescription}). You can now sign in through Caregiver Access.`}
          />
          <Link
            to={ROUTES.caregiverLogin}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-control bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Continue to Caregiver Sign In
          </Link>
        </div>
      ) : (
        <>
          <NotificationBanner
            severity="warning"
            title="Development-only synthetic activation"
            message="No real emails or SMS invitations are sent. Mock invitations, activations, credentials, and revocations are stored in memory only and do not persist across page reloads. Try pending fixture code PC-INV-2026-SANDUNI with NIC 199000000013, or invite a caregiver from the Patient Dashboard."
          />

          <form
            onSubmit={(event) => void handleSubmit(onSubmit)(event)}
            noValidate
            className="space-y-4"
          >
            <AuthenticationError message={errorMessage} />

            <FormField
              label="Invitation code"
              required
              hint="Provided by the patient in the Caregivers page (e.g. PC-INV-2026-SANDUNI)."
              error={errors.invitationCode?.message}
            >
              {(fieldProps) => (
                <Input
                  {...fieldProps}
                  {...register('invitationCode')}
                  placeholder="e.g. PC-INV-2026-SANDUNI"
                />
              )}
            </FormField>

            <FormField
              label="Caregiver NIC number"
              required
              hint="Must match the synthetic NIC attached to the pending invitation."
              error={errors.caregiverNic?.message}
            >
              {(fieldProps) => (
                <Input
                  {...fieldProps}
                  {...register('caregiverNic')}
                  placeholder="e.g. 199000000013"
                />
              )}
            </FormField>

            <FormField
              label="Create password"
              required
              hint="Minimum 8 characters for first-time activation (stored in memory only during this session; existing active caregivers keep their current password)."
              error={errors.password?.message}
            >
              {(fieldProps) => (
                <PasswordField
                  {...fieldProps}
                  {...register('password')}
                  autoComplete="new-password"
                  placeholder="Choose a demo password"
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
              Activate Caregiver Account
            </Button>
          </form>
        </>
      )}
    </PortalLoginLayout>
  );
}
