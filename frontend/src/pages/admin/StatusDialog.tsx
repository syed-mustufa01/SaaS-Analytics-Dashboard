import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Field } from '@/components/shared/Field';
import { Input } from '@/components/ui/input';
import { useSave } from '@/hooks/useData';
import { api } from '@/lib/api';

export interface Suspendable {
  id: string;
  name: string;
  status: 'active' | 'suspended';
}
/** Suspends or reactivates an organization or a user. The reason goes to the audit log. */
export function StatusDialog({ target, path, effect, onClose }: { target: Suspendable; path: string; effect: string; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const suspend = target.status === 'active';
  const save = useSave(() => api.patch(`${path}/${target.id}`, { status: suspend ? 'suspended' : 'active', reason }), { success: suspend ? `${target.name} is suspended` : `${target.name} is active again`, onSuccess: onClose });
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={suspend ? `Suspend ${target.name}?` : `Reactivate ${target.name}?`}
      description={suspend ? effect : 'Access works again at once.'}
      confirmLabel={suspend ? 'Suspend' : 'Reactivate'}
      harmless={!suspend}
      pending={save.isPending}
      onConfirm={() => save.mutate()}
    >
      <Field label="Reason" hint="Kept in the audit log.">
        <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </ConfirmDialog>
  );
}
export const ORG_EFFECT = 'Nobody in this organization can open it until you reactivate it. Its data and its subscription stay as they are.';
export const USER_EFFECT = 'This person is signed out everywhere and cannot log in until you reactivate the account.';
