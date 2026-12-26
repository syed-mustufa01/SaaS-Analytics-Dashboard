import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Table = ({ className, ...props }: ComponentProps<'table'>) => (
  <div className="relative w-full overflow-x-auto">
    <table data-slot="table" className={cn('w-full text-sm', className)} {...props} />
  </div>
);
export const TableHeader = (props: ComponentProps<'thead'>) => <thead {...props} />;
export const TableBody = ({ className, ...props }: ComponentProps<'tbody'>) => <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
export const TableRow = ({ className, ...props }: ComponentProps<'tr'>) => <tr className={cn('border-b', className)} {...props} />;
export const TableHead = ({ className, ...props }: ComponentProps<'th'>) => (
  <th scope="col" className={cn('text-muted-foreground h-10 px-3 text-left align-middle text-xs font-semibold whitespace-nowrap first:pl-5 last:pr-5', className)} {...props} />
);
export const TableCell = ({ className, ...props }: ComponentProps<'td'>) => (
  <td className={cn('px-3 py-3 align-middle first:pl-5 last:pr-5', className)} {...props} />
);
