import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';
import { api, ApiError, setSessionEndHandler } from '@/lib/api';
import { formatDate, formatTime, money, moneyRound, moneyShort } from '@/lib/format';
import type { Feature, Organization, Permission, Session } from '@/lib/types';

interface AuthState {
  session: Session | null;
  loading: boolean;
  /** Set when the server could not be asked who is signed in. */
  error: Error | null;
  retry: () => void;
  /** Reads the session again after signing in, switching organization or changing the profile. */
  refresh: () => Promise<Session | null>;
  signOut: () => Promise<void>;
}
const AuthContext = createContext<AuthState | null>(null);

const KEY = ['session'];
async function readSession(): Promise<Session | null> {
  try {
    return await api.get<Session>('/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const { data, isPending, error, refetch } = useQuery({ queryKey: KEY, queryFn: readSession, staleTime: 5 * 60_000, retry: 1 });

  useEffect(() => {
    setSessionEndHandler(() => {
      if (client.getQueryData(KEY)) client.setQueryData(KEY, null);
    });
  }, [client]);

  const value = useMemo<AuthState>(
    () => ({
      session: data ?? null,
      loading: isPending,
      error: data === undefined ? error : null,
      retry: () => void refetch(),
      refresh: async () => {
        const session = await readSession();
        // Nothing of the person or organization before may stay on the screen.
        client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
        client.setQueryData(KEY, session);
        return session;
      },
      signOut: async () => {
        await api.post('/auth/logout').catch(() => null);
        client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
        client.setQueryData(KEY, null);
      },
    }),
    [data, isPending, error, refetch, client],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const state = useContext(AuthContext);
  if (!state) throw new Error('useAuth needs an AuthProvider above it');
  return state;
}

/** The signed-in person. Only for pages behind RequireAuth. */
export function useSession(): Session {
  const { session } = useAuth();
  if (!session) throw new Error('useSession is only for pages that need a sign-in');
  return session;
}

/** Dates and times as this person wants them, in the time zone of the organization. */
export function useDates() {
  const { session } = useAuth();
  const zone = session?.organization?.timezone ?? 'UTC';
  const format = session?.preferences.dateFormat ?? 'MMM D, YYYY';
  return useMemo(
    () => ({
      zone,
      format,
      date: (at: string | null | undefined) => formatDate(at, zone, format),
      dateTime: (at: string | null | undefined) => (at ? `${formatDate(at, zone, format)}, ${formatTime(at, zone)}` : '–'),
    }),
    [zone, format],
  );
}

/** The current organization with its permissions, plan and formats. Only for pages behind RequireOrganization. */
export function useOrg() {
  const { organization } = useSession();
  if (!organization) throw new Error('useOrg is only for pages of an organization');
  const org: Organization = organization;
  const dates = useDates();
  return useMemo(
    () => ({
      org,
      ...dates,
      /** Hides what this role may not do. The API decides again on every request. */
      can: (permission: Permission) => org.permissions.includes(permission),
      has: (feature: Feature) => org.entitlements.features.includes(feature),
      money: (minor: number | null | undefined) => money(minor, org.currency),
      moneyRound: (minor: number | null | undefined) => moneyRound(minor, org.currency),
      moneyShort: (minor: number) => moneyShort(minor, org.currency),
    }),
    [org, dates],
  );
}
