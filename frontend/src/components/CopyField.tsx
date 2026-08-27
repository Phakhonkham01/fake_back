import { useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { copyToClipboard } from '../utils/qrcode';

/** Read-only value with a copy button; secrets can be masked until revealed. */
export function CopyField({
  label,
  value,
  secret = false,
  mono = true,
}: {
  label: string;
  value: string | null;
  secret?: boolean;
  mono?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(!secret);

  const copy = async () => {
    if (!value) return;
    if (await copyToClipboard(value)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const shown = !value ? '—' : revealed ? value : '•'.repeat(Math.min(value.length, 32));

  return (
    <div>
      <p className="field-label">{label}</p>
      <div className="flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-2.5">
        <span className={['min-w-0 flex-1 break-all text-sm text-ink-700', mono ? 'font-mono' : ''].join(' ')}>
          {shown}
        </span>
        {secret ? (
          <button
            type="button"
            onClick={() => setRevealed((r) => !r)}
            className="rounded-lg p-1.5 text-ink-400 transition hover:bg-white hover:text-ink-700"
            aria-label={revealed ? 'Hide' : 'Reveal'}
          >
            {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        ) : null}
        <button
          type="button"
          onClick={copy}
          disabled={!value}
          className="rounded-lg p-1.5 text-ink-400 transition hover:bg-white hover:text-brand-600 disabled:opacity-40"
          aria-label="Copy"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
