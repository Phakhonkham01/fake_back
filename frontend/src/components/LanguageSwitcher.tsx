import { Languages } from 'lucide-react';
import { useI18n, languages, type Language } from '../i18n';

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useI18n();

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => setLang(lang === 'lo' ? 'en' : 'lo')}
        className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-ink-600 transition hover:bg-ink-100"
        aria-label="Switch language"
      >
        <Languages className="h-4 w-4" />
        {lang === 'lo' ? 'ລາວ' : 'EN'}
      </button>
    );
  }

  return (
    <div className="inline-flex rounded-xl bg-ink-100 p-1">
      {(Object.keys(languages) as Language[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          className={[
            'rounded-lg px-3.5 py-1.5 text-sm font-semibold transition',
            lang === code ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-700',
          ].join(' ')}
        >
          {languages[code].label}
        </button>
      ))}
    </div>
  );
}
