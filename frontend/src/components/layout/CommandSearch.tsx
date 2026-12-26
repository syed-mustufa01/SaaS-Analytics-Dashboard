import { Command } from 'cmdk';
import { Package, Search, ShoppingCart, UserRound, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useDebounced } from '@/hooks/useDebounced';
import { useGet } from '@/hooks/useData';
import type { NavGroup } from '@/lib/navigation';
import type { Permission } from '@/lib/types';

interface Hit {
  kind: 'customer' | 'product' | 'sale' | 'transaction';
  id: string;
  title: string;
  detail: string;
  link: string;
}
const ICONS = { customer: UserRound, product: Package, sale: ShoppingCart, transaction: Wallet };
const HEADING = "[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium";
const ITEM = 'data-[selected=true]:bg-accent flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm';

/** Finds pages, and with an organization also its records. Opens with Ctrl K or Cmd K. */
export function CommandSearch({ nav, permissions, records }: { nav: NavGroup[]; permissions: Permission[]; records: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const term = useDebounced(text.trim(), 250);
  const navigate = useNavigate();
  const { data: hits, isFetching } = useGet<Hit[]>('/search', { q: term }, open && records && term.length >= 2);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const go = (to: string) => {
    setOpen(false);
    setText('');
    void navigate(to);
  };
  const pages = nav.flatMap((g) => g.items).filter((i) => (!i.needs || permissions.includes(i.needs)) && i.label.toLowerCase().includes(text.trim().toLowerCase()));
  const found = term.length >= 2 ? (hits ?? []) : [];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-muted-foreground hover:border-input focus-ring flex h-9 items-center gap-2 rounded-md border px-2.5 text-sm transition-colors max-md:size-9 max-md:justify-center max-md:border-transparent max-md:px-0 md:w-64"
      >
        <Search className="size-4" aria-hidden />
        <span className="max-md:sr-only">Search</span>
        <kbd className="bg-secondary ml-auto rounded px-1.5 py-0.5 font-sans text-[0.7rem] font-semibold max-md:hidden" aria-hidden>
          Ctrl K
        </kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:top-[18%] sm:max-w-xl sm:translate-y-0 sm:p-0 [&>button]:hidden">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">Type to find pages and records. Use the arrow keys and Enter to open one.</DialogDescription>
          <Command shouldFilter={false} loop>
            <div className="flex items-center gap-2.5 border-b px-4">
              <Search className="text-muted-foreground size-4 shrink-0" aria-hidden />
              <Command.Input value={text} onValueChange={setText} placeholder={records ? 'Search customers, orders, products and pages' : 'Search pages'} className="placeholder:text-muted-foreground h-13 w-full bg-transparent text-base outline-none md:text-sm" />
            </div>
            <Command.List className="max-h-[min(24rem,60dvh)] overflow-y-auto p-2">
              <Command.Empty className="text-muted-foreground py-10 text-center text-sm">{isFetching || term !== text.trim() ? 'Searching…' : 'Nothing found.'}</Command.Empty>
              {found.length > 0 && (
                <Command.Group heading="Records" className={HEADING}>
                  {found.map((hit) => {
                    const Icon = ICONS[hit.kind];
                    return (
                      <Command.Item key={hit.id} value={hit.id} onSelect={() => go(hit.link)} className={ITEM}>
                        <Icon className="text-muted-foreground size-4 shrink-0" aria-hidden />
                        <span className="truncate font-medium">{hit.title}</span>
                        <span className="text-muted-foreground ml-auto truncate pl-3 text-xs">{hit.detail}</span>
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}
              {pages.length > 0 && (
                <Command.Group heading="Pages" className={HEADING}>
                  {pages.map((page) => (
                    <Command.Item key={page.to} value={page.to} onSelect={() => go(page.to)} className={ITEM}>
                      <page.icon className="text-muted-foreground size-4 shrink-0" aria-hidden />
                      {page.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
