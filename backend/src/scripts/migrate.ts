/**
 * Applies supabase/migrations/*.sql over a direct PostgreSQL connection.
 *
 * The Supabase REST API cannot run DDL, so schema changes otherwise have to be
 * pasted into the dashboard by hand. This script removes that step.
 *
 * Needs DATABASE_URL in backend/.env:
 *   Supabase dashboard -> Project Settings -> Database -> Connection string
 *   -> URI, then replace [YOUR-PASSWORD] with the database password.
 *
 *   cd backend && npm run migrate
 *
 * Every migration is idempotent (create table if not exists / create or replace
 * / drop policy if exists), so re-running the whole set is safe.
 */
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { Client } from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const MIGRATIONS_DIR = path.resolve(process.cwd(), '..', 'supabase', 'migrations');

function fail(message: string): never {
  console.error(`\n[migrate] ${message}\n`);
  process.exit(1);
}

/**
 * Builds the direct-connection URI from SUPABASE_URL + DATABASE_PASSWORD so
 * only the password has to be supplied. Encoding the password here also avoids
 * the classic breakage where a literal `@` or `#` in a hand-pasted URI splits
 * the host off.
 */
function urlFromPassword(password: string): string | null {
  const projectUrl = process.env.SUPABASE_URL ?? '';
  const ref = projectUrl.match(/https:\/\/([a-z0-9]+)\.supabase\.co/i)?.[1];
  if (!ref) return null;
  return `postgresql://postgres:${encodeURIComponent(password)}@db.${ref}.supabase.co:5432/postgres`;
}

function resolveUrl(): string {
  const explicit = process.env.DATABASE_URL?.trim();
  if (explicit) return explicit;

  const password = process.env.DATABASE_PASSWORD?.trim();
  if (password) {
    const built = urlFromPassword(password);
    if (built) {
      console.log('[migrate] using DATABASE_PASSWORD + SUPABASE_URL');
      return built;
    }
    fail('DATABASE_PASSWORD is set but SUPABASE_URL is not a Supabase project URL.');
  }

  fail(
    'No database connection configured. Set ONE of these in backend/.env:\n\n' +
      '  DATABASE_PASSWORD=<your database password>      <- easiest\n' +
      '      Dashboard -> Project Settings -> Database -> Database password\n' +
      '      (use "Reset database password" if you do not have it)\n\n' +
      '  DATABASE_URL=postgresql://...                   <- full URI\n' +
      '      Dashboard -> Project Settings -> Database -> Connection string -> URI\n' +
      '      Use this if the direct host is unreachable from your network.',
  );
}

async function main() {
  const url = resolveUrl();

  if (!fs.existsSync(MIGRATIONS_DIR)) {
    fail(`Migrations folder not found: ${MIGRATIONS_DIR}`);
  }

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (files.length === 0) fail('No .sql files in supabase/migrations');

  const target = process.argv[2];
  const selected = target ? files.filter((f) => f.includes(target)) : files;

  if (selected.length === 0) {
    fail(`No migration matches "${target}". Available:\n  ${files.join('\n  ')}`);
  }

  // Supabase terminates non-TLS connections; the pooler presents a cert that
  // does not match the host, so verification is off for this admin script.
  const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

  try {
    await client.connect();
  } catch (error) {
    fail(
      `Could not connect: ${error instanceof Error ? error.message : String(error)}\n\n` +
        '  Check the password in DATABASE_URL, and prefer the pooler URI\n' +
        '  (aws-...pooler.supabase.com) over db.<ref>.supabase.co.',
    );
  }

  const { rows } = await client.query<{ db: string; version: string }>(
    'select current_database() as db, version() as version',
  );
  console.log(`[migrate] connected to "${rows[0]!.db}"`);
  console.log(`[migrate] ${rows[0]!.version.split(' ').slice(0, 2).join(' ')}\n`);

  let applied = 0;

  for (const file of selected) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    process.stdout.write(`  ${file} ... `);
    try {
      // No parameters, so pg uses the simple query protocol: the whole file
      // runs as one implicit transaction and dollar-quoting is passed through.
      await client.query(sql);
      console.log('OK');
      applied += 1;
    } catch (error) {
      console.log('FAILED');
      const e = error as { message?: string; position?: string; hint?: string; where?: string };
      console.error(`\n[migrate] ${file} failed:\n  ${e.message}`);
      if (e.hint) console.error(`  hint: ${e.hint}`);
      if (e.where) console.error(`  where: ${e.where}`);
      await client.end();
      process.exit(1);
    }
  }

  console.log(`\n[migrate] ${applied} migration(s) applied.`);

  // Prove the money path can generate a reference - this is the exact call
  // that fails when pgcrypto is not reachable from inside the function.
  const check = await client.query<{ result: string }>("select public.generate_reference('TST') as result");
  const value = check.rows[0]!.result;
  const hex = value.split('-')[2] ?? '';
  console.log(`[migrate] generate_reference('TST') -> ${value}  (${hex.length} hex chars)`);
  console.log(hex.length === 12 ? '[migrate] money path OK\n' : '[migrate] WARNING: still the old version\n');

  await client.end();
}

main().catch((error) => {
  console.error('[migrate] unexpected error:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
