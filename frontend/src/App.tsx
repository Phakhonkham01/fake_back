import { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { I18nProvider } from './i18n';
import { AppRoutes } from './routes';
import { useAuthStore } from './store/auth.store';

export default function App() {
  const hydrate = useAuthStore((s) => s.hydrate);

  // Validate the persisted session once, on boot.
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return (
    <I18nProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </I18nProvider>
  );
}
