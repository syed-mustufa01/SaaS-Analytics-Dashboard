import type { ReactNode } from 'react';
import { useOrg } from '@/hooks/useAuth';
import type { Permission } from '@/lib/types';
import { Unauthorized } from '@/pages/errors';

/** Keeps people off pages their role cannot use. The API refuses the data either way. */
export const Need = ({ permission, children }: { permission: Permission; children: ReactNode }) => (useOrg().can(permission) ? children : <Unauthorized />);
