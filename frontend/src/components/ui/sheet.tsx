import { Dialog as SheetPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { cn } from '@/lib/utils';
import { DialogOverlay } from './dialog';

export const Sheet = SheetPrimitive.Root;
export const SheetTitle = SheetPrimitive.Title;
export const SheetDescription = SheetPrimitive.Description;

export function SheetContent({ className, side = 'left', ...props }: ComponentProps<typeof SheetPrimitive.Content> & { side?: 'left' | 'right' }) {
  const returnFocus = useReturnFocus();
  return (
    <SheetPrimitive.Portal>
      <DialogOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          'data-[state=open]:animate-in data-[state=closed]:animate-out fixed inset-y-0 z-50 flex flex-col shadow-xl duration-200 outline-none',
          side === 'left'
            ? 'data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left left-0 w-72 max-w-[85vw]'
            : 'data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right bg-card right-0 w-full border-l sm:max-w-md',
          className,
        )}
        {...returnFocus}
        {...props}
      />
    </SheetPrimitive.Portal>
  );
}
