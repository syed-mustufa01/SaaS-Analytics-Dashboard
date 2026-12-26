import { Eye, EyeOff } from 'lucide-react';
import { cloneElement, type ComponentProps, type ReactElement, type ReactNode, useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { currencySymbol } from '@/lib/format';
import { cn } from '@/lib/utils';

interface FieldProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  className?: string;
  /** One control. It receives the id and the links to its hint and error. */
  children: ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>;
}
export function Field({ label, error, hint, className, children }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className={cn('grid min-w-0 content-start gap-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      {cloneElement(children, { id, 'aria-describedby': error || hint ? noteId : undefined, 'aria-invalid': error ? true : undefined })}
      {(error || hint) && (
        <p id={noteId} className={cn('text-xs', error ? 'text-destructive font-medium' : 'text-muted-foreground')} role={error ? 'alert' : undefined}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function PasswordInput(props: ComponentProps<'input'>) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} className="pr-11" autoCapitalize="none" spellCheck={false} />
      <button
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
        className="text-muted-foreground hover:text-foreground focus-ring absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md"
      >
        <Icon className="size-4" />
      </button>
    </div>
  );
}

export function MoneyInput({ currency, className, ...props }: ComponentProps<'input'> & { currency: string }) {
  const symbol = currencySymbol(currency);
  return (
    <div className="relative">
      <span className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm" aria-hidden>
        {symbol}
      </span>
      <Input inputMode="decimal" autoComplete="off" placeholder="0.00" {...props} className={cn('figures', symbol.length > 2 ? 'pl-13' : symbol.length > 1 ? 'pl-10' : 'pl-7', className)} />
    </div>
  );
}

export interface Option {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}
interface PickerProps extends Omit<ComponentProps<typeof SelectTrigger>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  /** Offers a first entry that stands for no choice, as filters need. */
  all?: string;
}
const ALL = '__all';
export const Picker = ({ value, onChange, options, placeholder, all, disabled, ...trigger }: PickerProps) => (
  <Select value={value || (all ? ALL : '')} onValueChange={(v) => onChange(v === ALL ? '' : v)} disabled={disabled}>
    <SelectTrigger {...trigger}>
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent>
      {all && <SelectItem value={ALL}>{all}</SelectItem>}
      {options.map((o) => (
        <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
