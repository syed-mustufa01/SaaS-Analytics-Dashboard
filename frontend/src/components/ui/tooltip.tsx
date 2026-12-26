import { Tooltip as TooltipPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';

export const TooltipProvider = TooltipPrimitive.Provider;

export function Tooltip({ label, side = 'top', children, disabled }: { label: ReactNode; side?: 'top' | 'right' | 'bottom'; children: ReactNode; disabled?: boolean }) {
  if (disabled) return children;
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className="bg-foreground text-background animate-in fade-in-0 zoom-in-95 z-50 max-w-64 rounded-md px-2.5 py-1.5 text-xs font-medium"
        >
          {label}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
