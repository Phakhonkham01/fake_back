import type { ReactNode } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { formatAmount } from '../utils/format';

/** Full-bleed success / failure screen used after transfers and payments. */
export function ResultScreen({
  kind,
  title,
  amount,
  rows,
  actions,
  note,
}: {
  kind: 'success' | 'error';
  title: string;
  amount?: number | string;
  rows?: { label: string; value: ReactNode }[];
  actions?: ReactNode;
  note?: ReactNode;
}) {
  const success = kind === 'success';

  return (
    <div className="mx-auto max-w-md animate-fade-up">
      <div className="card overflow-hidden p-0">
        <div
          className={[
            'flex flex-col items-center px-6 py-8 text-center text-white',
            success ? 'bg-gradient-to-br from-emerald-500 to-emerald-600' : 'bg-gradient-to-br from-red-500 to-red-600',
          ].join(' ')}
        >
          <span className="grid h-16 w-16 place-items-center rounded-full bg-white/20">
            {success ? <CheckCircle2 className="h-9 w-9" /> : <XCircle className="h-9 w-9" />}
          </span>
          <h1 className="mt-4 text-xl font-bold tracking-tight">{title}</h1>
          {amount !== undefined ? (
            <p className="mt-2 text-3xl font-bold tabular">
              {formatAmount(amount)}
              <span className="ml-1.5 text-base font-semibold text-white/75">LAK</span>
            </p>
          ) : null}
        </div>

        {rows?.length ? (
          <dl className="divide-y divide-ink-100 px-5">
            {rows.map((row) => (
              <div key={row.label} className="flex items-start justify-between gap-4 py-3">
                <dt className="text-sm text-ink-500">{row.label}</dt>
                <dd className="max-w-[60%] break-words text-right text-sm font-semibold text-ink-900">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        {note ? <div className="border-t border-ink-100 px-5 py-3 text-sm text-ink-500">{note}</div> : null}

        {actions ? <div className="flex flex-col gap-2 border-t border-ink-100 p-5">{actions}</div> : null}
      </div>
    </div>
  );
}
