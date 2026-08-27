import { z } from 'zod';
import { pin } from './common.validators';

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^(\+?856|0)\d{7,10}$/, 'Enter a valid Lao phone number, e.g. 02012345678'));

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(3, 'Full name is too short').max(120),
    phone,
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
    password,
    pin,
    confirmPin: pin.optional(),
    nationalId: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{6,20}$/, 'National ID must be 6-20 letters or digits'),
  })
  .refine((data) => !data.confirmPin || data.confirmPin === data.pin, {
    path: ['confirmPin'],
    message: 'PINs do not match',
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const verifyPinSchema = z.object({ pin });

export const changePinSchema = z.object({
  currentPin: pin,
  newPin: pin,
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10, 'refreshToken is required'),
});

export type RegisterBody = z.infer<typeof registerSchema>;
export type LoginBody = z.infer<typeof loginSchema>;
