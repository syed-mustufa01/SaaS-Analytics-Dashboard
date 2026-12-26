import { CircleAlert, CircleCheck, FileUp } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useOrg } from '@/hooks/useAuth';
import { useRows, useSave } from '@/hooks/useData';
import { api, saveFile, messageOf } from '@/lib/api';
import { dayIn, plural } from '@/lib/format';
import type { Product } from '@/lib/types';

interface ImportResult {
  rows: number;
  valid: number;
  duplicates: number[];
  errors: { row: number; message: string }[];
  newCustomers: number;
  total: number;
  imported: number;
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { money, zone } = useOrg();
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null);
  const [over, setOver] = useState(false);
  const { data: products } = useRows<Product[]>('/products', { billing: 'one_time', pageSize: 1 });
  const check = useSave((csv: string) => api.post<ImportResult>('/sales/import', { csv, commit: false }), { onError: (e) => toast.error(messageOf(e)) });
  const commit = useSave(() => api.post<ImportResult>('/sales/import', { csv: file!.csv, commit: true }), { success: (r) => `Imported ${plural(r.imported, 'order')}`, onSuccess: onClose });
  const result = check.data;

  const choose = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (chosen.size > 1_900_000) return void toast.error('The file is too large. Split it into files below 1.9 MB.');
    const csv = await chosen.text();
    setFile({ name: chosen.name, csv });
    check.mutate(csv);
  };
  const template = () => {
    const sku = products?.data[0]?.sku ?? 'YOUR-SKU';
    const rows = [
      'order_ref,date,customer_email,customer_name,country,sku,quantity,unit_price,status,payment_method',
      `WEB-1001,${dayIn(zone, new Date())},casey@customer.example,Casey Doyle,US,${sku},2,,completed,card`,
    ];
    void saveFile('tessaly-orders-template.csv', new Blob([`${rows.join('\r\n')}\r\n`], { type: 'text/csv' }));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import orders</DialogTitle>
          <DialogDescription>
            One order per row, up to 2,000 rows. Every row is checked before anything is stored.{' '}
            <button type="button" onClick={template} className="text-primary focus-ring rounded-sm font-semibold hover:underline">
              Download a template
            </button>
          </DialogDescription>
        </DialogHeader>
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void choose(e.dataTransfer.files[0]);
          }}
          className={`has-focus-visible:ring-ring/45 grid cursor-pointer justify-items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center text-sm transition-colors has-focus-visible:ring-[3px] ${over ? 'border-primary bg-accent' : 'border-input hover:bg-muted'}`}
        >
          <FileUp className="text-primary mb-1 size-6" strokeWidth={1.6} aria-hidden />
          <span className="font-semibold">{file ? file.name : 'Choose a CSV file or drop it here'}</span>
          <span className="text-muted-foreground">{file ? 'Choose another file' : 'Needs order_ref, date, customer_email, sku and quantity'}</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {check.isPending && <p role="status" className="text-muted-foreground text-sm">Checking the rows…</p>}
        {result && !check.isPending && (
          <div role="status" className="grid gap-3 text-sm">
            <p className="flex items-start gap-2 font-medium">
              {result.errors.length ? <CircleAlert className="text-destructive mt-0.5 size-4 shrink-0" aria-hidden /> : <CircleCheck className="text-positive mt-0.5 size-4 shrink-0" aria-hidden />}
              <span>
                {plural(result.valid, 'order')} ready ({money(result.total)})
                {result.newCustomers > 0 && `, ${plural(result.newCustomers, 'new customer')}`}
                {result.duplicates.length > 0 && `, ${result.duplicates.length} already imported and skipped`}
                {result.errors.length > 0 && `, ${plural(result.errors.length, 'row')} to fix`}.
              </span>
            </p>
            {result.errors.length > 0 && (
              <ul className="max-h-44 overflow-y-auto rounded-md border" tabIndex={0} aria-label="Rows to fix">
                {result.errors.slice(0, 100).map((e) => (
                  <li key={e.row} className="flex gap-3 border-b px-3 py-2 last:border-0">
                    <span className="text-muted-foreground figures w-14 shrink-0">Row {e.row}</span>
                    {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!result?.valid || result.errors.length > 0 || check.isPending} loading={commit.isPending} onClick={() => commit.mutate()}>
            Import {result?.valid ? plural(result.valid, 'order') : 'orders'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
