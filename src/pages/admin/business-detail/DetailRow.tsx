import type { ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';

type DetailRowProps = {
  label: string;
  children: ReactNode;
  action?: ReactNode;
};

/**
 * Key-value row inside an admin detail panel.
 */
export function DetailRow({ label, children, action }: DetailRowProps) {
  return (
    <div className='flex items-start justify-between gap-3 py-2 border-b border-hairline last:border-b-0 text-xs'>
      <span className='text-ink-muted text-[11px] shrink-0'>{label}</span>
      <div className='flex items-center justify-end gap-1.5 font-medium text-ink text-right break-all'>
        <span>{children}</span>
        {action}
      </div>
    </div>
  );
}

type CopyValueButtonProps = {
  value: string;
  label: string;
  copyKey: string;
  activeCopyKey: string | null;
  onCopy: (text: string, label: string, key: string) => void;
};

/**
 * Compact clipboard copy trigger for IDs, merchant codes, and bank numbers.
 */
export function CopyValueButton({
  value,
  label,
  copyKey,
  activeCopyKey,
  onCopy,
}: CopyValueButtonProps) {
  const isCopied = activeCopyKey === copyKey;
  return (
    <button
      type='button'
      onClick={() => onCopy(value, label, copyKey)}
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      className='rounded p-1 text-ink-subtle hover:text-ink hover:bg-panel-subtle transition-colors shrink-0 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
    >
      {isCopied ? <Check className='h-3.5 w-3.5 text-success-600' /> : <Copy className='h-3.5 w-3.5' />}
    </button>
  );
}
