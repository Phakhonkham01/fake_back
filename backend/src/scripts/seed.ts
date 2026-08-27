/**
 * Seeds the demo accounts from section 19 of the spec.
 *
 * Passwords and PINs come from backend/.env (SEED_PASSWORD / SEED_PIN) and are
 * never written into source or into the database in plaintext. Re-running is
 * safe: existing users are reused and balances are reset to the demo values.
 *
 *   cd backend && npm run seed
 */
import { db } from '../config/supabase';
import { env } from '../config/env';
import { hashPin, generateApiKey, randomSecret } from '../utils/crypto';
import { logger } from '../utils/logger';
import type { BankAccount, Merchant, Profile, UserRole } from '../types';

interface SeedUser {
  email: string;
  fullName: string;
  phone: string;
  nationalId: string;
  role: UserRole;
  balance: number;
  accountName: string;
}

const USERS: SeedUser[] = [
  {
    email: 'user1@test.local',
    fullName: 'Test User One',
    phone: '02011110001',
    nationalId: 'LAOID000001',
    role: 'USER',
    balance: 5_000_000,
    accountName: 'Test User One - Main',
  },
  {
    email: 'user2@test.local',
    fullName: 'Test User Two',
    phone: '02011110002',
    nationalId: 'LAOID000002',
    role: 'USER',
    balance: 3_000_000,
    accountName: 'Test User Two - Main',
  },
  {
    email: 'merchant@test.local',
    fullName: 'Demo Coffee Shop Owner',
    phone: '02011110003',
    nationalId: 'LAOID000003',
    role: 'MERCHANT',
    balance: 1_000_000,
    accountName: 'Demo Coffee Shop - Settlement',
  },
  {
    email: 'admin@test.local',
    fullName: 'System Administrator',
    phone: '02011110004',
    nationalId: 'LAOID000004',
    role: 'ADMIN',
    balance: 0,
    accountName: 'Administrator - Main',
  },
];

const MERCHANT_NAME = 'Demo Coffee Shop';

function fail(message: string): never {
  logger.error(message);
  process.exit(1);
}

/** Finds an auth user id by email, paging through the admin user list. */
async function findAuthUserId(email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail(`listUsers failed: ${error.message}`);
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureAuthUser(user: SeedUser, password: string): Promise<string> {
  const { data, error } = await db.auth.admin.createUser({
    email: user.email,
    password,
    email_confirm: true,
    user_metadata: { full_name: user.fullName },
  });

  if (!error && data.user) {
    logger.info(`auth user created: ${user.email}`);
    return data.user.id;
  }

  if (error && !/already|registered|exists/i.test(error.message)) {
    fail(`createUser(${user.email}) failed: ${error.message}`);
  }

  const existingId = await findAuthUserId(user.email);
  if (!existingId) fail(`could not resolve existing auth user for ${user.email}`);

  // Reset the password so .env stays the source of truth on re-runs.
  const { error: updateError } = await db.auth.admin.updateUserById(existingId, { password });
  if (updateError) fail(`password reset for ${user.email} failed: ${updateError.message}`);

  logger.info(`auth user reused: ${user.email}`);
  return existingId;
}

async function ensureProfile(userId: string, user: SeedUser, pinHash: string): Promise<Profile> {
  const { data, error } = await db
    .from('profiles')
    .upsert(
      {
        id: userId,
        full_name: user.fullName,
        phone: user.phone,
        email: user.email,
        national_id: user.nationalId,
        role: user.role,
        pin_hash: pinHash,
      },
      { onConflict: 'id' },
    )
    .select('*')
    .single<Profile>();

  if (error) fail(`profile upsert for ${user.email} failed: ${error.message}`);
  return data;
}

async function ensureAccount(userId: string, user: SeedUser): Promise<BankAccount> {
  const { data: existing, error: lookupError } = await db
    .from('bank_accounts')
    .select('*')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle<BankAccount>();

  if (lookupError) fail(`account lookup for ${user.email} failed: ${lookupError.message}`);

  if (existing) {
    const { data, error } = await db
      .from('bank_accounts')
      .update({ balance: user.balance, account_name: user.accountName, status: 'ACTIVE' })
      .eq('id', existing.id)
      .select('*')
      .single<BankAccount>();
    if (error) fail(`balance reset for ${user.email} failed: ${error.message}`);
    return data;
  }

  const { data, error } = await db
    .rpc('create_bank_account', {
      p_user_id: userId,
      p_account_name: user.accountName,
      p_initial_balance: user.balance,
      p_is_primary: true,
    })
    .single<BankAccount>();

  if (error) fail(`account creation for ${user.email} failed: ${error.message}`);
  return data;
}

async function ensureMerchant(userId: string, settlementAccountId: string): Promise<{ merchant: Merchant; apiKey: string | null }> {
  const { data: existing, error: lookupError } = await db
    .from('merchants')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle<Merchant>();

  if (lookupError) fail(`merchant lookup failed: ${lookupError.message}`);

  if (existing) {
    const { data, error } = await db
      .from('merchants')
      .update({
        merchant_name: MERCHANT_NAME,
        callback_url: env.SEED_MERCHANT_CALLBACK_URL,
        settlement_account_id: settlementAccountId,
        status: 'ACTIVE',
      })
      .eq('id', existing.id)
      .select('*')
      .single<Merchant>();

    if (error) fail(`merchant update failed: ${error.message}`);
    // The stored key hash is irreversible, so an existing key cannot be shown
    // again. Rotate from the merchant dashboard if you need a fresh one.
    return { merchant: data, apiKey: null };
  }

  const { apiKey, hash, prefix } = generateApiKey();

  const { data, error } = await db
    .from('merchants')
    .insert({
      user_id: userId,
      merchant_name: MERCHANT_NAME,
      merchant_code: 'MCH-DEMOCOFFEE',
      callback_url: env.SEED_MERCHANT_CALLBACK_URL,
      api_key_hash: hash,
      api_key_prefix: prefix,
      webhook_secret: randomSecret(24),
      settlement_account_id: settlementAccountId,
    })
    .select('*')
    .single<Merchant>();

  if (error) fail(`merchant creation failed: ${error.message}`);
  return { merchant: data, apiKey };
}

async function main() {
  const password = env.SEED_PASSWORD;
  const pin = env.SEED_PIN;

  if (!password || password.length < 8) {
    fail('SEED_PASSWORD is missing or shorter than 8 characters. Set it in backend/.env.');
  }
  if (!pin || !/^\d{6}$/.test(pin)) {
    fail('SEED_PIN must be exactly 6 digits. Set it in backend/.env.');
  }

  logger.info('--- LaoBank Simulator seed ---');
  logger.info(`target: ${env.SUPABASE_URL}`);

  const pinHash = await hashPin(pin);
  const summary: { email: string; role: UserRole; account: string; balance: number }[] = [];
  let merchantAccountId: string | null = null;
  let merchantUserId: string | null = null;

  for (const user of USERS) {
    const userId = await ensureAuthUser(user, password);
    await ensureProfile(userId, user, pinHash);
    const account = await ensureAccount(userId, user);

    if (user.role === 'MERCHANT') {
      merchantAccountId = account.id;
      merchantUserId = userId;
    }

    summary.push({
      email: user.email,
      role: user.role,
      account: account.account_number,
      balance: user.balance,
    });
  }

  let apiKey: string | null = null;
  let merchantCode = '';

  if (merchantUserId && merchantAccountId) {
    const result = await ensureMerchant(merchantUserId, merchantAccountId);
    apiKey = result.apiKey;
    merchantCode = result.merchant.merchant_code;
  }

  const line = '-'.repeat(72);
  console.log(`\n${line}`);
  console.log('Seed complete. All money below is VIRTUAL test money.');
  console.log(line);
  for (const row of summary) {
    console.log(
      `${row.email.padEnd(24)} ${row.role.padEnd(9)} ${row.account.padEnd(16)} LAK ${row.balance.toLocaleString('en-US')}`,
    );
  }
  console.log(line);
  console.log(`Password for every demo account: value of SEED_PASSWORD in backend/.env`);
  console.log(`PIN for every demo account:      value of SEED_PIN in backend/.env`);
  if (merchantCode) {
    console.log(`Merchant:                        ${MERCHANT_NAME} (${merchantCode})`);
    console.log(`Merchant callback URL:           ${env.SEED_MERCHANT_CALLBACK_URL}`);
  }
  if (apiKey) {
    console.log(`Merchant API key (shown once):   ${apiKey}`);
  } else if (merchantCode) {
    console.log('Merchant API key:                unchanged (rotate in the merchant dashboard to see a new one)');
  }
  console.log(`${line}\n`);
}

main().catch((error) => {
  logger.error('seed failed', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
