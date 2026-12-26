import { Avatar as AvatarPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]!.toUpperCase()).join('');
  return (
    <AvatarPrimitive.Root data-slot="avatar" aria-hidden className={cn('relative flex size-9 shrink-0 overflow-hidden rounded-full', className)}>
      {src && <AvatarPrimitive.Image src={src} alt="" className="size-full object-cover" />}
      <AvatarPrimitive.Fallback className="bg-primary text-primary-foreground grid size-full place-items-center text-[0.8em] font-bold">{initials}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
