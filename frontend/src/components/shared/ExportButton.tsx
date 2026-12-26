import { Download, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { useOrg } from '@/hooks/useAuth';
import { useDownload } from '@/hooks/useData';
import type { Query } from '@/lib/api';

/** Downloads the list as it is filtered now. */
export function ExportButton({ path, query }: { path: string; query: Query }) {
  const { has } = useOrg();
  const download = useDownload();
  const included = has('csv_export');
  return (
    <Tooltip label="Your plan does not include CSV export" disabled={included}>
      <span>
        <Button variant="outline" size="sm" loading={download.isPending} disabled={!included} onClick={() => download.mutate({ path, query })}>
          {included ? !download.isPending && <Download /> : <Lock />} Export CSV
        </Button>
      </span>
    </Tooltip>
  );
}
