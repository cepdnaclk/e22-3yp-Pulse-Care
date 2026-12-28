import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Plus, ShieldOff, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingState } from '@/components/common/LoadingState';
import { NotificationBanner } from '@/components/common/NotificationBanner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { StatusBadge, type StatusTone } from '@/components/ui/StatusBadge';
import { AuthenticationError } from '@/features/auth/components/AuthenticationError';
import { useSession } from '@/features/auth/hooks/useSession';
import { type InviteCaregiverFormValues, inviteCaregiverSchema } from '@/features/auth/validation';
import { ApiError } from '@/services/api/httpClient';
import {
  invitePatientCaregiver,
  revokePatientCaregiver,
} from '@/services/api/relationshipsService';
import {
  usePatientCaregiversQuery,
  usePatientsQuery,
} from '@/services/queries/usePulseCareQueries';
import type { CaregiverAssociationStatus, PatientCaregiverAssociation } from '@/types';
import { formatDateTime } from '@/utils/dateTime';

const STATUS_BADGE: Record<CaregiverAssociationStatus, { label: string; tone: StatusTone }> = {
  active: { label: 'Active', tone: 'success' },
  pending: { label: 'Pending activation', tone: 'warning' },
  revoked: { label: 'Revoked', tone: 'neutral' },
};

/**
 * Basic patient caregiver-management demonstration page (`/patient/dashboard/caregivers`).
 * Demonstrates viewing existing associations, initiating a synthetic invitation,
 * and revoking an association with immediate access removal.
 *
 * Mock invitation and revocation changes are stored in-memory only and are not
 * persistent across browser reloads.
 */
export function PatientCaregiversPage() {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [revokeTarget, setRevokeTarget] = useState<PatientCaregiverAssociation | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const patientsQuery = usePatientsQuery(session);
  const ownPatient = patientsQuery.data?.[0] ?? null;
  const caregiversQuery = usePatientCaregiversQuery(session, ownPatient?.id ?? null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteCaregiverFormValues>({
    resolver: zodResolver(inviteCaregiverSchema),
    defaultValues: {
      caregiverName: '',
      caregiverNic: '',
      relationshipDescription: '',
    },
  });

  const inviteMutation = useMutation({
    mutationFn: async (values: InviteCaregiverFormValues) => {
      if (!session || !ownPatient) throw new Error('Patient profile unavailable.');
      return invitePatientCaregiver(session, ownPatient.id, values);
    },
    onMutate: () => {
      setInviteError(null);
    },
    onSuccess: (created) => {
      reset();
      setInviteError(null);
      setStatusNotice(
        `Synthetic invitation created for ${created.caregiverName} (code: ${created.invitationCode ?? 'N/A'}). No real email or SMS was sent — use /patient/caregiver/activate to test activation. Mock changes stay in memory only and reset on page reload.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['patient-caregivers'] });
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        setInviteError(error.message);
      } else {
        setInviteError('Unable to create the caregiver invitation. Please try again.');
      }
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (association: PatientCaregiverAssociation) => {
      if (!session || !ownPatient) throw new Error('Patient profile unavailable.');
      return revokePatientCaregiver(session, ownPatient.id, association.id);
    },
    onSuccess: (revoked) => {
      setRevokeTarget(null);
      setStatusNotice(
        `Access revoked for ${revoked.caregiverName}. They can no longer view your monitoring data during this session (mock revocations are in-memory only and reset on page reload).`,
      );
      void queryClient.invalidateQueries({ queryKey: ['patient-caregivers'] });
    },
  });

  const associations = caregiversQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Authorised caregivers"
        description="Manage who is authorised to view your monitoring status and assist with blood pressure tracking."
      />

      <NotificationBanner
        severity="warning"
        title="In-memory mock caregiver data"
        message="Synthetic caregiver invitations, activations, and revocations are stored in memory only and do not persist across page reloads."
      />

      {statusNotice ? (
        <NotificationBanner
          severity="info"
          title="Caregiver association updated"
          message={statusNotice}
          onDismiss={() => setStatusNotice(null)}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Existing associations list */}
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Caregiver associations</CardTitle>
                <CardDescription>
                  Only caregivers with an active association can access your monitoring information.
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent>
              {patientsQuery.isLoading || caregiversQuery.isLoading ? (
                <LoadingState label="Loading caregiver associations..." variant="skeleton" />
              ) : patientsQuery.isError || caregiversQuery.isError ? (
                <ErrorState
                  title="Unable to load caregiver associations"
                  onRetry={() => void caregiversQuery.refetch()}
                />
              ) : associations.length === 0 ? (
                <EmptyState
                  icon={<UserCheck aria-hidden="true" className="size-6" />}
                  title="No caregivers linked yet"
                  description="Invite a trusted family member or caregiver using the form."
                />
              ) : (
                <ul className="space-y-3">
                  {associations.map((assoc) => {
                    const badge = STATUS_BADGE[assoc.status];
                    return (
                      <li
                        key={assoc.id}
                        className="flex flex-col gap-3 rounded-control border border-border bg-surface-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-fg">{assoc.caregiverName}</p>
                            <StatusBadge
                              tone={badge.tone}
                              icon={
                                assoc.status === 'active' ? (
                                  <CheckCircle2 aria-hidden="true" className="size-3.5" />
                                ) : assoc.status === 'pending' ? (
                                  <Clock aria-hidden="true" className="size-3.5" />
                                ) : (
                                  <ShieldOff aria-hidden="true" className="size-3.5" />
                                )
                              }
                            >
                              {badge.label}
                            </StatusBadge>
                          </div>
                          <p className="text-sm text-fg-muted">
                            Relationship: {assoc.relationshipDescription}
                          </p>
                          <p className="text-xs text-fg-muted">
                            Invited {formatDateTime(assoc.invitedAt)}
                            {assoc.activatedAt
                              ? ` · Activated ${formatDateTime(assoc.activatedAt)}`
                              : ''}
                            {assoc.revokedAt ? ` · Revoked ${formatDateTime(assoc.revokedAt)}` : ''}
                          </p>
                          {assoc.status === 'pending' && assoc.invitationCode ? (
                            <p className="text-xs font-medium text-fg">
                              Dev invitation code:{' '}
                              <code className="rounded bg-surface px-1.5 py-0.5 font-mono">
                                {assoc.invitationCode}
                              </code>
                            </p>
                          ) : null}
                        </div>

                        {assoc.status !== 'revoked' ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setRevokeTarget(assoc)}
                            className="shrink-0"
                          >
                            Revoke access
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Invite form */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Invite a caregiver</CardTitle>
              <CardDescription>
                Creates an in-memory synthetic pending invitation (no real email or SMS is sent, and
                reloading the page resets mock data).
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            <form
              onSubmit={(event) =>
                void handleSubmit((values) => inviteMutation.mutate(values))(event)
              }
              noValidate
              className="space-y-4"
            >
              <AuthenticationError message={inviteError} />
              <FormField label="Caregiver full name" required error={errors.caregiverName?.message}>
                {(fieldProps) => (
                  <Input
                    {...fieldProps}
                    {...register('caregiverName')}
                    placeholder="e.g. Nadeesha Jayasinghe"
                  />
                )}
              </FormField>

              <FormField
                label="Caregiver NIC number"
                required
                hint="Synthetic NIC string for dev testing."
                error={errors.caregiverNic?.message}
              >
                {(fieldProps) => (
                  <Input
                    {...fieldProps}
                    {...register('caregiverNic')}
                    placeholder="e.g. 199500000018"
                  />
                )}
              </FormField>

              <FormField
                label="Relationship"
                required
                error={errors.relationshipDescription?.message}
              >
                {(fieldProps) => (
                  <Input
                    {...fieldProps}
                    {...register('relationshipDescription')}
                    placeholder="e.g. Daughter, Son, Spouse"
                  />
                )}
              </FormField>

              <Button
                type="submit"
                variant="primary"
                loading={inviteMutation.isPending}
                leftIcon={<Plus aria-hidden="true" className="size-4" />}
                className="w-full"
              >
                Create synthetic invitation
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        title="Revoke caregiver access?"
        description="This immediately removes access to your monitoring information."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="critical"
              loading={revokeMutation.isPending}
              onClick={() => {
                if (revokeTarget) revokeMutation.mutate(revokeTarget);
              }}
            >
              Revoke access
            </Button>
          </>
        }
      >
        <p className="text-sm text-fg-muted">
          {revokeTarget
            ? `${revokeTarget.caregiverName} (${revokeTarget.relationshipDescription}) will immediately lose access to your Pulse Care data, including any active caregiver session.`
            : ''}
        </p>
      </Dialog>
    </div>
  );
}
