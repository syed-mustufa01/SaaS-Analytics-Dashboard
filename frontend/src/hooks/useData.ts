import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, type Query, messageOf } from '@/lib/api';

/** Reads one address. The address and the query are the cache key, and old rows stay visible while new ones load. */
export const useGet = <T>(path: string, query?: Query, enabled = true) => useQuery({ queryKey: [path, query ?? null], queryFn: () => api.get<T>(path, query), placeholderData: keepPreviousData, enabled });
export const useRows = <T>(path: string, query?: Query, enabled = true) => useQuery({ queryKey: [path, 'page', query ?? null], queryFn: () => api.page<T>(path, query), placeholderData: keepPreviousData, enabled });
/** Something that belongs to one record: nothing of the record before may show while it loads. */
export const useRecord = <T>(path: string | null) => useQuery({ queryKey: [path], queryFn: () => api.get<T>(path!), enabled: path !== null });

interface SaveOptions<T> {
  success?: string | ((data: T) => string);
  onSuccess?: (data: T) => void;
  /** Replaces the error toast, for example to mark form fields. */
  onError?: (error: unknown) => void;
}
/** One change can move totals, lists and notifications at once, so every cached answer is asked again. */
export function useSave<Input = void, T = unknown>(save: (input: Input) => Promise<T>, { success, onSuccess, onError }: SaveOptions<T> = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: (data) => {
      void client.invalidateQueries();
      if (success) toast.success(typeof success === 'string' ? success : success(data));
      onSuccess?.(data);
    },
    onError: onError ?? ((error) => toast.error(messageOf(error))),
  });
}

export const useDownload = () =>
  useMutation({
    mutationFn: ({ path, query }: { path: string; query?: Query }) => api.download(path, query),
    onSuccess: (name) => toast.success(`Downloaded ${name}`),
    onError: (error) => toast.error(messageOf(error)),
  });
