import { formatAmount, formatAmountInput } from '../utils/format';
import { Field } from './Field';

/**
 * Money input that shows thousands separators while typing but reports a plain
 * number, so LAK amounts never reach the API as "5,000,000".
 */
export function AmountInput({
  value,
  onChange,
  label,
  hint,
  error,
  disabled,
  autoFocus,
  max,
  quickAmounts,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  label?: string;
  hint?: React.ReactNode;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  max?: number;
  quickAmounts?: number[];
}) {
  const display = value === null ? '' : formatAmount(value);

  return (
    <Field label={label} hint={hint} error={error} htmlFor="amount">
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-400">
          LAK
        </span>
        <input
          id="amount"
          name="amount"
          inputMode="numeric"
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={disabled}
          value={display}
          placeholder="0"
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, '');
            if (!digits) {
              onChange(null);
              return;
            }
            const next = Number(digits);
            onChange(max !== undefined && next > max ? max : next);
          }}
          className={[
            'input-base pl-14 text-right text-2xl font-bold tabular',
            error ? 'input-error' : '',
          ].join(' ')}
        />
      </div>

      {quickAmounts?.length ? (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {quickAmounts.map((amount) => (
            <button
              key={amount}
              type="button"
              disabled={disabled}
              onClick={() => onChange(amount)}
              className="shrink-0 rounded-full bg-ink-100 px-3.5 py-1.5 text-sm font-semibold text-ink-600 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
            >
              {formatAmountInput(String(amount))}
            </button>
          ))}
        </div>
      ) : null}
    </Field>
  );
}
