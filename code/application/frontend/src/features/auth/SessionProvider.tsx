import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { env } from '@/config/env';
import { getRelationshipsVersion, subscribeRelationships } from '@/mocks/relationshipsStore';
import { mockAuthService } from '@/services/auth/authService';
import { clearDevSession, readDevSession, writeDevSession } from '@/services/auth/devSession';
import type { PortalCredentialsInput, Session, UserRole } from '@/types';
import { SessionContext, type SessionContextValue } from './sessionContext';

interface SessionProviderProps {
  children: ReactNode;
  /** Defaults to `env.enableDevRoleSwitcher`; overrideable in tests. */
  allowDevRoleSwitcher?: boolean;
}

export function SessionProvider({
  children,
  allowDevRoleSwitcher = env.enableDevRoleSwitcher,
}: SessionProviderProps) {
  const queryClient = useQueryClient();

  // Re-evaluate live session validity whenever caregiver relationships change (e.g. live revocation).
  const relationshipsVersion = useSyncExternalStore(
    subscribeRelationships,
    getRelationshipsVersion,
    getRelationshipsVersion,
  );

  // Ignore any persisted development session when dev role switching is disabled.
  const [rawSession, setRawSession] = useState<Session | null>(() =>
    readDevSession(allowDevRoleSwitcher),
  );

  const sessionValidation = useMemo(() => {
    void relationshipsVersion;
    return mockAuthService.validateSession(rawSession, { allowMockAuth: allowDevRoleSwitcher });
  }, [rawSession, allowDevRoleSwitcher, relationshipsVersion]);

  // If the stored/active session is no longer valid (e.g. caregiver association revoked), deny access.
  const session = sessionValidation.valid ? rawSession : null;

  const signInWithCredentials = useCallback(
    async (input: PortalCredentialsInput): Promise<Session> => {
      const next = await mockAuthService.authenticate(input, {
        allowMockAuth: allowDevRoleSwitcher,
      });
      // Clear cached user-specific queries before switching identities.
      queryClient.clear();
      writeDevSession(next, allowDevRoleSwitcher);
      setRawSession(next);
      return next;
    },
    [allowDevRoleSwitcher, queryClient],
  );

  const signInAsRole = useCallback(
    (role: UserRole): Session | null => {
      if (!allowDevRoleSwitcher) return null;
      try {
        const next = mockAuthService.createRoleSwitchSession(role, {
          allowDevRoleSwitcher,
        });
        queryClient.clear();
        writeDevSession(next, allowDevRoleSwitcher);
        setRawSession(next);
        return next;
      } catch {
        return null;
      }
    },
    [allowDevRoleSwitcher, queryClient],
  );

  const signOut = useCallback(() => {
    void mockAuthService.logout();
    clearDevSession();
    setRawSession(null);
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      sessionValidation,
      devRoleSwitcherEnabled: allowDevRoleSwitcher,
      signInWithCredentials,
      signInAsRole,
      signOut,
    }),
    [
      session,
      sessionValidation,
      allowDevRoleSwitcher,
      signInWithCredentials,
      signInAsRole,
      signOut,
    ],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}
