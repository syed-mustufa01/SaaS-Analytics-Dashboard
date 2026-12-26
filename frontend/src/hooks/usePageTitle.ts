import { useEffect } from 'react';

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Tessaly` : 'Tessaly';
  }, [title]);
}
