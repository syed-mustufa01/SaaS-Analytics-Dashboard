import { useEffect } from 'react';
import { api } from '@/lib/api';
import { readStored } from '@/lib/storage';
import type { Theme } from '@/lib/types';
import { useAuth } from './useAuth';
import { useTheme } from './useTheme';

/** The theme belongs to the person: a choice is kept on this device at once, and with the account for the next one. */
export function useThemeChoice() {
  const { session } = useAuth();
  const { theme, setTheme } = useTheme();
  const choose = (next: Theme) => {
    setTheme(next);
    // Not worth a message: the choice already works here.
    if (session) void api.patch('/account/preferences', { theme: next }).catch(() => null);
  };
  return { theme, choose };
}

/** On a device without a choice of its own, the one of the account applies. */
export function useAccountTheme(theme: Theme) {
  const { setTheme } = useTheme();
  useEffect(() => {
    if (!readStored('theme') && theme !== 'system') setTheme(theme);
  }, [theme, setTheme]);
}
