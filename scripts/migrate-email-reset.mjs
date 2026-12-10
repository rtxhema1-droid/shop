#!/usr/bin/env node
/**
 * One-off schema setup for the email password reset. Run by hand, NEVER from the request path or the build.
 *
 *   MIGRATE_DATABASE_URL=<direct, non-pooler Postgres URL> node scripts/migrate-email-reset.mjs
 *
 * - New table only (email_resets) + two indexes. It never ALTERs or locks users/password_resets.
 * - The old password_resets table is left exactly as it is; nothing reads it any more.
 * - lock_timeout 5s, statement_timeout 30s, pg_try_advisory_lock: if anything is busy it exits with a clear message and changes nothing.
 * - Idempotent (CREATE TABLE IF NOT EXISTS). Safe to run twice.
 * - Add --check to only report whether the table exists (read only).
 */
import pg from 'pg'

const url = process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL
if (!url) { console.error('Set MIGRATE_DATABASE_URL (direct Postgres URL).'); process.exit(2) }
const checkOnly = process.argv.includes('--check')
const LOCK_KEY = 7274003 // different from the app init lock (7274001) and the taager migration (7274002)

const DDL = [
  `CREATE TABLE IF NOT EXISTS email_resets (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     email TEXT NOT NULL,
     code_hash TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     attempts INTEGER NOT NULL DEFAULT 0,
     consumed INTEGER NOT NULL DEFAULT 0 CHECK (consumed IN (0, 1)),
     created_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_email_resets_email ON email_resets(email, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_email_resets_user ON email_resets(user_id, created_at)`,
]
const TABLES = ['email_resets']

const parsed = new URL(url)
const local = ['localhost', '127.0.0.1'].includes(parsed.hostname)
parsed.searchParams.delete('sslmode')
const client = new pg.Client({
  connectionString: parsed.toString(),
  ssl: local ? undefined : { rejectUnauthorized: true, ca: process.env.DATABASE_CA_CERT?.replace(/\\n/g, '\n') || undefined },
  connectionTimeoutMillis: 10_000,
})

async function existing() {
  const r = await client.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = ANY($1)`, [TABLES])
  return r.rows.map((x) => x.table_name)
}

try {
  await client.connect()
  await client.query("SET lock_timeout = '5s'")
  await client.query("SET statement_timeout = '30s'")
  const have = await existing()
  console.log('existing email-reset tables:', have.join(', ') || '(none)')
  if (checkOnly) { console.log(have.length === TABLES.length ? 'READY' : 'MISSING: ' + TABLES.filter((t) => !have.includes(t)).join(', ')); process.exit(have.length === TABLES.length ? 0 : 1) }
  const got = await client.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK_KEY])
  if (!got.rows[0].ok) { console.error('Another migration holds the lock. Nothing changed. Try again later.'); process.exit(3) }
  try {
    for (const sql of DDL) await client.query(sql)
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => undefined)
  }
  const after = await existing()
  console.log(after.length === TABLES.length ? 'OK: email_resets present' : 'WARNING: missing ' + TABLES.filter((t) => !after.includes(t)).join(', '))
  process.exit(after.length === TABLES.length ? 0 : 1)
} catch (error) {
  console.error('Migration failed, nothing was waited on forever:', error.message)
  process.exit(4)
} finally {
  await client.end().catch(() => undefined)
}
