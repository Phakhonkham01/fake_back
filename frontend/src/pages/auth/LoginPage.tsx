import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LogIn } from 'lucide-react';
import { Button } from '../../components/Button';
import { TextInput } from '../../components/Field';
import { ErrorBlock } from '../../components/Feedback';
import { useAuthStore } from '../../store/auth.store';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';

const schema = z.object({
  email: z.string().trim().min(1).email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuthStore((s) => s.login);

  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const profile = await login(values.email, values.password);
      const from = (location.state as { from?: string } | null)?.from;
      // Send each role straight to the console it actually uses.
      const fallback =
        profile.role === 'ADMIN'
          ? '/admin/dashboard'
          : profile.role === 'MERCHANT'
            ? '/merchant/dashboard'
            : '/dashboard';
      navigate(from && from !== '/login' ? from : fallback, { replace: true });
    } catch (error) {
      setServerError(errorMessage(error));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-ink-900">{t('auth.loginTitle')}</h1>
      <p className="mt-1.5 text-ink-500">{t('auth.loginSubtitle')}</p>

      {serverError ? (
        <div className="mt-5">
          <ErrorBlock message={serverError} />
        </div>
      ) : null}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextInput
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          placeholder="user1@test.local"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextInput
          label={t('auth.password')}
          type="password"
          autoComplete="current-password"
          placeholder="********"
          error={errors.password?.message}
          {...register('password')}
        />

        <Button type="submit" size="lg" fullWidth loading={isSubmitting} icon={<LogIn className="h-5 w-5" />}>
          {t('auth.submitLogin')}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-500">
        {t('auth.noAccount')}{' '}
        <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
          {t('auth.submitRegister')}
        </Link>
      </p>
    </div>
  );
}
