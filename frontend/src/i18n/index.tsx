import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { languages, type Language, type TranslationKey } from './translations';

const STORAGE_KEY = 'laobank.language';

function initialLanguage(): Language {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'lo' || stored === 'en') return stored;
  const fromEnv = import.meta.env.VITE_DEFAULT_LANGUAGE;
  return fromEnv === 'en' ? 'en' : 'lo';
}

interface I18nValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(initialLanguage);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      const template = languages[lang].dict[key] ?? languages.en.dict[key] ?? key;
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (out, [name, value]) => out.replace(new RegExp(`\{${name}\}`, 'g'), String(value)),
        template,
      );
    },
    [lang],
  );

  const value = useMemo<I18nValue>(() => ({ lang, setLang: setLangState, t }), [lang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}

/** Shorthand for components that only need the translate function. */
export function useT() {
  return useI18n().t;
}

export type { Language, TranslationKey };
export { languages };
