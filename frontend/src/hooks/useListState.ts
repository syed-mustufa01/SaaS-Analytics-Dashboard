import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** Keeps filters, sorting and the page in the address, so that a view can be shared, reloaded and left with Back. */
export function useListState() {
  const [params, setParams] = useSearchParams();
  const get = useCallback((key: string) => params.get(key) ?? '', [params]);
  const set = useCallback(
    (changes: Record<string, string | number | null | undefined>) =>
      setParams(
        (before) => {
          const next = new URLSearchParams(before);
          // Another filter is another list, so it starts at the first page.
          if (!('page' in changes)) next.delete('page');
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === undefined || value === '') next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace: true, preventScrollReset: true },
      ),
    [setParams],
  );
  const pick = (...keys: string[]) => Object.fromEntries(keys.map((k) => [k, params.get(k) ?? undefined]));
  return { get, set, pick, page: Number(params.get('page')) || 1 };
}
export type ListState = ReturnType<typeof useListState>;
