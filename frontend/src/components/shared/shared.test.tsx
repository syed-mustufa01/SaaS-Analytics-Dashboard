import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { safeNext } from '@/components/layout/guards';
import { useListState } from '@/hooks/useListState';
import { describeDevice } from '@/pages/app/Profile';
import { ConfirmDialog } from './ConfirmDialog';
import { type Column, DataTable } from './DataTable';
import { SearchBox } from './Filters';

const Address = () => <output>{useLocation().search}</output>;
function Search() {
  const list = useListState();
  return (
    <>
      <SearchBox list={list} label="Search" placeholder="" />
      <button onClick={() => list.set({ q: null })}>Clear all</button>
      <Address />
    </>
  );
}
interface Row {
  id: string;
  name: string;
}
const COLUMNS: Column<Row>[] = [{ key: 'name', header: 'Name', sort: 'name', cell: (r) => r.name }];
function Table({ rows, error }: { rows?: Row[]; error?: unknown }) {
  const list = useListState();
  return (
    <>
      <DataTable label="People" columns={COLUMNS} rows={rows} rowKey={(r) => r.id} list={list} defaultSort="-createdAt" error={error} loading={!rows && !error} empty={<p>Nobody yet</p>} meta={rows && { page: 1, pageSize: 1, total: 2, pages: 2 }} />
      <Address />
    </>
  );
}
const at = (path: string, node: React.ReactNode) => render(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>);

describe('SearchBox', () => {
  it('writes to the address after a pause and starts at the first page', async () => {
    at('/?page=3&q=old', <Search />);
    const box = screen.getByRole('searchbox');
    expect(box).toHaveValue('old');
    await userEvent.clear(box);
    await userEvent.type(box, 'new');
    expect(screen.getByRole('status')).toHaveTextContent('?page=3&q=old');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('?q=new'));
    fireEvent.click(screen.getByText('Clear all'));
    expect(box).toHaveValue('');
  });
});

describe('DataTable', () => {
  it('sorts and turns pages through the address', async () => {
    at('/', <Table rows={[{ id: '1', name: 'Ada' }]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(screen.getByRole('status').textContent).toMatch(/sort=-?name/);
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByRole('status')).toHaveTextContent('page=2');
  });
  it('shows an empty list and an error', () => {
    at('/', <Table rows={[]} />);
    expect(screen.getByText('Nobody yet')).toBeInTheDocument();
    at('/', <Table error={new Error('x')} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
  });
});

describe('ConfirmDialog', () => {
  it('acts only after the confirmation', async () => {
    const act = vi.fn();
    const close = vi.fn();
    render(<ConfirmDialog open onOpenChange={close} title="Delete it?" description="Gone." confirmLabel="Delete" pending={false} onConfirm={act} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(act).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(act).toHaveBeenCalledOnce();
  });
});

describe('small rules', () => {
  it('only returns to pages of this app after signing in', () => {
    expect(safeNext('/app/sales?q=a')).toBe('/app/sales?q=a');
    for (const bad of ['//evil.example', 'https://evil.example', '/application', '/\\evil.example', 'javascript:alert(1)', null]) expect(safeNext(bad)).toBeNull();
  });
  it('names a device', () => {
    expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1')).toEqual({ name: 'Safari on iOS', mobile: true });
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0').name).toBe('Edge on Windows');
  });
});
