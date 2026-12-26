import { useRef } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { toPicture } from '@/lib/image';

export function PictureField({ name, value, onChange, pending, square }: { name: string; value: string | null; onChange: (value: string | null) => void; pending: boolean; square?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const word = square ? 'logo' : 'picture';
  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange(await toPicture(file));
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} src={value} className={square ? 'size-16 rounded-lg text-xl' : 'size-16 text-xl'} />
      <div className="grid gap-1.5">
        <div className="flex gap-2">
          <Button variant="outline" size="sm" loading={pending} onClick={() => input.current?.click()}>
            {value ? `Change ${word}` : `Add a ${word}`}
          </Button>
          {value && (
            <Button variant="ghost" size="sm" className="text-muted-foreground" disabled={pending} onClick={() => onChange(null)}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-muted-foreground text-xs">PNG, JPEG or WebP. It is cropped to a square.</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label={`Choose a ${word}`}
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
