import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Store } from 'lucide-react';
import { PageHeader, Card, SectionHeader } from '../../components/Card';
import { Button } from '../../components/Button';
import { TextInput } from '../../components/Field';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { MockBanner } from '../../components/MockBanner';
import { authApi } from '../../services/auth.service';
import { useAuthStore } from '../../store/auth.store';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { toast } from '../../store/ui.store';
import { formatDate } from '../../utils/format';

export function SettingsPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';
  const profile = useAuthStore((s) => s.profile);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changePin = async () => {
    setBusy(true);
    setError(null);
    try {
      await authApi.changePin(currentPin, newPin);
      toast.success(t('settings.pinChanged'));
      setCurrentPin('');
      setNewPin('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const rows = [
    { label: t('auth.fullName'), value: profile?.full_name },
    { label: t('auth.email'), value: profile?.email },
    { label: t('auth.phone'), value: profile?.phone },
    { label: t('auth.nationalId'), value: profile?.national_id },
    { label: t('settings.role'), value: profile?.role },
    { label: t('settings.memberSince'), value: formatDate(profile?.created_at, locale) },
  ];

  const pinValid = /^\d{6}$/.test(currentPin) && /^\d{6}$/.test(newPin) && currentPin !== newPin;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t('settings.title')} />

      <MockBanner />

      <Card padded={false}>
        <div className="px-5 pt-5">
          <SectionHeader title={t('settings.profile')} />
        </div>
        <dl className="divide-y divide-ink-100 px-5 pb-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4 py-3">
              <dt className="text-sm text-ink-500">{row.label}</dt>
              <dd className="text-right text-sm font-semibold text-ink-900">{row.value ?? '-'}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <SectionHeader title={t('settings.language')} />
        <LanguageSwitcher />
      </Card>

      <Card>
        <SectionHeader title={t('settings.security')} subtitle={t('auth.pinHint')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label={t('settings.currentPin')}
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={currentPin}
            onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, ''))}
          />
          <TextInput
            label={t('settings.newPin')}
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={newPin}
            onChange={(event) => setNewPin(event.target.value.replace(/\D/g, ''))}
            error={error ?? undefined}
          />
        </div>
        <Button
          className="mt-4"
          loading={busy}
          disabled={!pinValid}
          icon={<KeyRound className="h-4 w-4" />}
          onClick={() => void changePin()}
        >
          {t('settings.changePin')}
        </Button>
      </Card>

      {profile?.role === 'USER' ? (
        <Card>
          <SectionHeader title={t('merchant.becomeTitle')} subtitle={t('merchant.becomeBody')} />
          <Link to="/merchant/register">
            <Button variant="secondary" icon={<Store className="h-4 w-4" />}>
              {t('merchant.create')}
            </Button>
          </Link>
        </Card>
      ) : null}
    </div>
  );
}
