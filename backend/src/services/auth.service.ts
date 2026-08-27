import { auth as anonClient, db } from '../config/supabase';
import { env } from '../config/env';
import { ApiError, fromDbError } from '../utils/ApiError';
import { hashPin, verifyPin } from '../utils/crypto';
import { logger } from '../utils/logger';
import type { BankAccount, Profile, PublicProfile, UserRole } from '../types';
import { recordAudit } from './audit.service';
import { createNotification } from './notification.service';

export interface RegisterInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  pin: string;
  nationalId: string;
  role?: UserRole;
}

function strip(profile: Profile): PublicProfile {
  const { pin_hash: _pinHash, ...rest } = profile;
  return rest;
}

async function assertUnique(field: 'phone' | 'email' | 'national_id', value: string) {
  const { data, error } = await db.from('profiles').select('id').eq(field, value).maybeSingle();
  if (error) throw ApiError.internal('PROFILE_LOOKUP_FAILED', error.message);
  if (data) {
    const labels: Record<typeof field, string> = {
      phone: 'phone number',
      email: 'email address',
      national_id: 'national ID',
    };
    throw ApiError.conflict(`${field.toUpperCase()}_TAKEN`, `That ${labels[field]} is already registered.`);
  }
}

/**
 * Registration is a 4-step provisioning flow: auth user -> profile ->
 * first bank account -> audit trail. If a later step fails the auth user is
 * removed again so the caller can retry with the same email.
 */
export async function register(
  input: RegisterInput,
  ip: string,
): Promise<{ profile: PublicProfile; account: BankAccount }> {
  const email = input.email.toLowerCase().trim();

  await assertUnique('email', email);
  await assertUnique('phone', input.phone);
  await assertUnique('national_id', input.nationalId);

  const { data: createdUser, error: createError } = await db.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName },
  });

  if (createError || !createdUser.user) {
    const message = createError?.message ?? 'Could not create the auth user.';
    if (/already/i.test(message)) throw ApiError.conflict('EMAIL_TAKEN', 'That email address is already registered.');
    throw ApiError.internal('AUTH_USER_CREATE_FAILED', message);
  }

  const userId = createdUser.user.id;

  const rollback = async (reason: string) => {
    logger.warn('rolling back registration', { userId, reason });
    await db.auth.admin.deleteUser(userId).catch((e) => logger.error('rollback deleteUser failed', String(e)));
  };

  try {
    const { data: profile, error: profileError } = await db
      .from('profiles')
      .insert({
        id: userId,
        full_name: input.fullName,
        phone: input.phone,
        email,
        national_id: input.nationalId,
        role: input.role ?? 'USER',
        pin_hash: await hashPin(input.pin),
      })
      .select('*')
      .single<Profile>();

    if (profileError) throw fromDbError(profileError);

    const { data: account, error: accountError } = await db
      .rpc('create_bank_account', {
        p_user_id: userId,
        p_account_name: `${input.fullName} - Main`,
        p_initial_balance: env.INITIAL_ACCOUNT_BALANCE,
        p_is_primary: true,
      })
      .single<BankAccount>();

    if (accountError) throw fromDbError(accountError);

    await createNotification({
      userId,
      title: 'Welcome to LaoBank Simulator',
      message:
        `Your account ${account.account_number} is ready with ` +
        `LAK ${env.INITIAL_ACCOUNT_BALANCE.toLocaleString('en-US')} of virtual test money.`,
      type: 'SYSTEM',
      metadata: { account_id: account.id },
    });

    await recordAudit({
      userId,
      action: 'USER_REGISTERED',
      entityType: 'profiles',
      entityId: userId,
      metadata: { email, account_number: account.account_number, role: profile.role },
      ip,
    });

    return { profile: strip(profile), account };
  } catch (error) {
    await rollback(error instanceof Error ? error.message : 'unknown');
    throw error;
  }
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
  tokenType: string;
}

export async function login(
  email: string,
  password: string,
  ip: string,
): Promise<{ session: Session; profile: PublicProfile }> {
  const { data, error } = await anonClient.auth.signInWithPassword({
    email: email.toLowerCase().trim(),
    password,
  });

  if (error || !data.session || !data.user) {
    await recordAudit({ action: 'LOGIN_FAILED', metadata: { email }, ip });
    throw ApiError.unauthorized('INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }

  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .maybeSingle<Profile>();

  if (profileError) throw ApiError.internal('PROFILE_LOOKUP_FAILED', profileError.message);
  if (!profile) throw ApiError.unauthorized('PROFILE_MISSING', 'No profile exists for this account.');

  await recordAudit({
    userId: profile.id,
    action: 'LOGIN_SUCCESS',
    entityType: 'profiles',
    entityId: profile.id,
    ip,
  });

  return {
    session: {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at ?? null,
      tokenType: data.session.token_type,
    },
    profile: strip(profile),
  };
}

export async function refresh(refreshToken: string): Promise<{ session: Session }> {
  const { data, error } = await anonClient.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session) {
    throw ApiError.unauthorized('REFRESH_FAILED', 'Could not refresh the session.');
  }
  return {
    session: {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at ?? null,
      tokenType: data.session.token_type,
    },
  };
}

export async function logout(accessToken: string, userId: string, ip: string): Promise<void> {
  const { error } = await db.auth.admin.signOut(accessToken, 'local');
  if (error) logger.warn('signOut returned an error', error.message);
  await recordAudit({ userId, action: 'LOGOUT', entityType: 'profiles', entityId: userId, ip });
}

/**
 * PIN check used to confirm transfers and payments. Failures are audited so an
 * attacker probing PINs leaves a trail; the rate limiter caps attempts.
 */
export async function checkPin(userId: string, pin: string, ip: string): Promise<boolean> {
  const { data, error } = await db
    .from('profiles')
    .select('pin_hash')
    .eq('id', userId)
    .maybeSingle<{ pin_hash: string }>();

  if (error) throw ApiError.internal('PROFILE_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.unauthorized('PROFILE_MISSING');

  const valid = await verifyPin(pin, data.pin_hash);

  await recordAudit({
    userId,
    action: valid ? 'PIN_VERIFIED' : 'PIN_VERIFICATION_FAILED',
    entityType: 'profiles',
    entityId: userId,
    ip,
  });

  return valid;
}

/** Throws 401 when the PIN is wrong. Used by transfer/payment flows. */
export async function assertPin(userId: string, pin: string, ip: string): Promise<void> {
  const valid = await checkPin(userId, pin, ip);
  if (!valid) throw ApiError.unauthorized('INVALID_PIN', 'The PIN you entered is incorrect.');
}

export async function changePin(
  userId: string,
  currentPin: string,
  newPin: string,
  ip: string,
): Promise<void> {
  await assertPin(userId, currentPin, ip);
  const { error } = await db.from('profiles').update({ pin_hash: await hashPin(newPin) }).eq('id', userId);
  if (error) throw fromDbError(error);
  await recordAudit({ userId, action: 'PIN_CHANGED', entityType: 'profiles', entityId: userId, ip });
}

export async function getProfile(userId: string): Promise<PublicProfile> {
  const { data, error } = await db.from('profiles').select('*').eq('id', userId).maybeSingle<Profile>();
  if (error) throw ApiError.internal('PROFILE_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.notFound('PROFILE_NOT_FOUND');
  return strip(data);
}
