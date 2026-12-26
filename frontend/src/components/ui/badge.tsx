import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva("inline-flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3", {
  variants: {
    variant: {
      neutral: 'bg-secondary text-secondary-foreground',
      accent: 'bg-primary/10 text-primary dark:text-foreground',
      positive: 'bg-positive/12 text-positive',
      warning: 'bg-warning/12 text-warning',
      destructive: 'bg-destructive/12 text-destructive',
    },
  },
  defaultVariants: { variant: 'neutral' },
});

export const Badge = ({ className, variant, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) => (
  <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
);
