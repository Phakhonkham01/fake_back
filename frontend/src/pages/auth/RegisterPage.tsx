import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus } from 'lucide-react';
import { Button } from '../../components/Button';
import { TextInput } from '../../components/Field';
import { ErrorBlock } from '../../components/Feedback';
import { authApi } from '../../services/auth.service';
import { useI18n } from '../../i18n';
import { errorMessage } from '../../utils/errors';
import { toast } from '../../store/ui.store';

const schema = z
  .object({
    fullName: z.string().trim().min(3, 'Full name is too short').max(120),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s-]/g, ''))
      .pipe(z.string().regex(/^(\+?856|0)\d{7,10}$/, 'Enter a valid Lao phone number, e.g. 02012345678')),
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
    nationalId: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{6,20}$/, 'National ID must be 6-20 letters or digits'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Password must contain a letter')
      .regex(/\d/, 'Password must contain a number'),
    pin: z.string().regex(/^\d{6}$/, 'PIN must be exactly 6 digits'),
    confirmPin: z.string().regex(/^\d{6}$/, 'PIN must be exactly 6 digits'),
  })
  .refine((data) => data.pin === data.confirmPin, {
    path: ['confirmPin'],
    message: 'PINs do not match',
  });

type FormValues = z.infer<typeof schema>;

export function RegisterPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const result = await authApi.register(values);
      toast.success(`${t('auth.registerSuccess')} (${result.account.account_number})`);
      navigate('/login', { replace: true });
    } catch (error) {
      setServerError(errorMessage(error));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-ink-900">{t('auth.registerTitle')}</h1>
      <p className="mt-1.5 text-ink-500">{t('auth.registerSubtitle')}</p>

      {serverError ? (
        <div className="mt-5">
          <ErrorBlock message={serverError} />
        </div>
      ) : null}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextInput
          label={t('auth.fullName')}
          autoComplete="name"
          placeholder="Somchai Vongsa"
          error={errors.fullName?.message}
          {...register('fullName')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label={t('auth.phone')}
            inputMode="tel"
            autoComplete="tel"
            placeholder="02012345678"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <TextInput
            label={t('auth.nationalId')}
            placeholder="LAOID123456"
            error={errors.nationalId?.message}
            {...register('nationalId')}
          />
        </div>

        <TextInput
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          placeholder="you@test.local"
          error={errors.email?.message}
          {...register('email')}
        />

        <TextInput
          label={t('auth.password')}
          type="password"
          autoComplete="new-password"
          placeholder="********"
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label={t('auth.pin')}
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="******"
            error={errors.pin?.message}
            hint={t('auth.pinHint')}
            {...register('pin')}
          />
          <TextInput
            label={t('auth.confirmPin')}
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="******"
            error={errors.confirmPin?.message}
            {...register('confirmPin')}
          />
        </div>

        <Button type="submit" size="lg" fullWidth loading={isSubmitting} icon={<UserPlus className="h-5 w-5" />}>
          {t('auth.submitRegister')}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-500">
        {t('auth.hasAccount')}{' '}
        <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
          {t('auth.submitLogin')}
        </Link>
      </p>
    </div>
  );
}
