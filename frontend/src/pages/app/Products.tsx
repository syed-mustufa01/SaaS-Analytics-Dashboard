import { Archive, ArchiveRestore, Package, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { RowMenu } from '@/components/shared/RowMenu';
import { EmptyState } from '@/components/shared/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useOrg } from '@/hooks/useAuth';
import { useGet, useRows, useSave } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { api } from '@/lib/api';
import { count } from '@/lib/format';
import type { Product } from '@/lib/types';
import { ProductForm } from './records/ProductForm';

const FILTERS = ['q', 'billing', 'category', 'status'];

export default function Products() {
  const { money, moneyRound, can } = useOrg();
  const list = useListState();
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [archiving, setArchiving] = useState<Product | null>(null);
  const rows = useRows<Product[]>('/products', { ...list.pick(...FILTERS, 'sort'), page: list.page });
  const { data: categories } = useGet<string[]>('/products/categories');
  const archive = useSave((p: Product) => api.post(`/products/${p.id}/archive`, { archived: p.status === 'active' }), { success: () => (archiving?.status === 'active' ? 'Product archived' : 'Product restored'), onSuccess: () => setArchiving(null) });
  const write = can('products:write');
  const columns: Column<Product>[] = [
    {
      key: 'name',
      header: 'Product',
      sort: 'name',
      cell: (p) => (
        <span className="grid max-w-72 leading-tight">
          <span className="truncate font-semibold">{p.name}</span>
          <span className="text-muted-foreground truncate text-xs">{p.sku}</span>
        </span>
      ),
    },
    { key: 'category', header: 'Category', sort: 'category', cell: (p) => p.category, hide: 'md' },
    { key: 'billing', header: 'Sold as', cell: (p) => <Badge variant={p.billing === 'recurring' ? 'accent' : 'neutral'}>{p.billing === 'recurring' ? 'Subscription' : 'One-time'}</Badge>, hide: 'sm' },
    {
      key: 'price',
      header: 'Price',
      sort: 'price',
      align: 'right',
      cell: (p) => (
        <span className="grid leading-tight">
          <span className="font-semibold">{money(p.price)}</span>
          {p.annualPrice !== null && <span className="text-muted-foreground text-xs">{money(p.annualPrice)} yearly</span>}
        </span>
      ),
    },
    { key: 'sold', header: 'Sold', align: 'right', cell: (p) => (p.billing === 'recurring' ? `${count(p.subscribers)} subscribed` : `${count(p.unitsSold)} units`), hide: 'lg' },
    { key: 'earned', header: 'Earned', align: 'right', cell: (p) => <span className="font-semibold">{p.billing === 'recurring' ? <>{moneyRound(p.mrr)} <span className="text-muted-foreground font-normal">MRR</span></> : moneyRound(p.salesAmount)}</span> },
    ...(write
      ? [
          {
            key: 'menu',
            header: '',
            align: 'right' as const,
            className: 'w-12',
            cell: (p: Product) => (
              <RowMenu label={`Actions for ${p.name}`}>
                {p.status === 'active' && (
                  <DropdownMenuItem onSelect={() => setEditing(p)}>
                    <Pencil /> Edit
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => setArchiving(p)}>
                  {p.status === 'active' ? <Archive /> : <ArchiveRestore />} {p.status === 'active' ? 'Archive' : 'Restore'}
                </DropdownMenuItem>
              </RowMenu>
            ),
          },
        ]
      : []),
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="Products" description="What you sell once, and the plans your customers subscribe to">
        {write && (
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus /> New product
          </Button>
        )}
      </PageHeader>
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search products" placeholder="Name or SKU" />
          <Picker size="sm" className="w-40" aria-label="Sold as" value={list.get('billing')} onChange={(billing) => list.set({ billing })} all="All kinds" options={[{ value: 'one_time', label: 'One-time' }, { value: 'recurring', label: 'Subscriptions' }]} />
          <Picker size="sm" className="w-40" aria-label="Category" value={list.get('category')} onChange={(category) => list.set({ category })} all="All categories" options={(categories ?? []).map((c) => ({ value: c, label: c }))} />
          <Picker size="sm" className="w-32" aria-label="Archive" value={list.get('status')} onChange={(status) => list.set({ status })} all="Current" options={[{ value: 'archived', label: 'Archived' }]} />
          <ClearFilters list={list} keys={FILTERS} />
        </div>
        <DataTable
          label="Products"
          columns={columns}
          rows={rows.data?.data}
          meta={rows.data?.meta}
          rowKey={(p) => p.id}
          loading={rows.isPending}
          stale={rows.isPlaceholderData}
          error={rows.error}
          onRetry={() => void rows.refetch()}
          list={list}
          defaultSort="name"
          empty={
            <EmptyState icon={Package} title="No products found" action={write && <Button onClick={() => setEditing('new')}>Add a product</Button>}>
              {FILTERS.some((k) => list.get(k)) ? 'Try other filters.' : 'Add what you sell, and record orders and subscriptions with it.'}
            </EmptyState>
          }
        />
      </section>
      {editing && <ProductForm product={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={archiving !== null}
        onOpenChange={() => setArchiving(null)}
        title={archiving?.status === 'active' ? `Archive ${archiving.name}?` : `Restore ${archiving?.name}?`}
        description={archiving?.status === 'active' ? 'It can no longer be chosen for new orders or subscriptions. Everything recorded with it stays.' : 'It can be chosen for new orders and subscriptions again.'}
        confirmLabel={archiving?.status === 'active' ? 'Archive product' : 'Restore'}
        harmless={archiving?.status !== 'active'}
        pending={archive.isPending}
        onConfirm={() => archive.mutate(archiving!)}
      />
    </div>
  );
}
