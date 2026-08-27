import { SelectInput } from './Field';
import { formatAmount } from '../utils/format';
import { useT } from '../i18n';
import type { BankAccount } from '../types';

export function AccountSelect({
  accounts,
  value,
  onChange,
  label,
  disabled,
  showBalance = true,
}: {
  accounts: BankAccount[];
  value: string;
  onChange: (accountId: string) => void;
  label?: string;
  disabled?: boolean;
  showBalance?: boolean;
}) {
  const t = useT();
  const selected = accounts.find((a) => a.id === value);

  return (
    <div>
      <SelectInput
        label={label ?? t('transfer.from')}
        name="senderAccountId"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {accounts.map((account) => (
          <option key={account.id} value={account.id} disabled={account.status !== 'ACTIVE'}>
            {account.account_name} · {account.account_number}
            {showBalance ? ` · ${formatAmount(account.balance)} LAK` : ''}
          </option>
        ))}
      </SelectInput>

      {showBalance && selected ? (
        <p className="mt-1.5 text-sm text-ink-500">
          {t('transfer.available')}:{' '}
          <span className="font-semibold tabular text-ink-700">{formatAmount(selected.balance)} LAK</span>
        </p>
      ) : null}
    </div>
  );
}
