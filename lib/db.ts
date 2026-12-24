import { Pool } from "pg";

/**
 * Postgres (Coolify) connection for lead persistence.
 * Returns null when DATABASE_URL is not set, so callers degrade gracefully.
 */
let pool: Pool | null | undefined;

export function getPool(): Pool | null {
  if (pool !== undefined) return pool;
  const url = process.env.DATABASE_URL;
  pool = url ? new Pool({ connectionString: url, max: 3 }) : null;
  return pool;
}

let ensured = false;
export async function ensureSchema(p: Pool) {
  if (ensured) return;
  await p.query(`
    create table if not exists leads (
      id          uuid primary key default gen_random_uuid(),
      name        text not null,
      phone       text not null,
      address     text not null,
      notes       text,
      source_path text,
      status      text not null default 'new',
      created_at  timestamptz not null default now()
    )
  `);
  // Idempotent column add for pre-existing tables.
  await p.query("alter table leads add column if not exists notes text");
  // Abandoned-form drafts (mirrors supabase/migrations/0002_partial_leads.sql).
  await p.query(`
    create table if not exists partial_leads (
      id         text primary key,
      name       text not null,
      phone      text not null,
      phone_key  text not null,
      fields     jsonb not null default '{}',
      page       text,
      status     text not null default 'partial',
      attempts   int not null default 0,
      due_at     timestamptz not null,
      created_at timestamptz not null default now()
    )
  `);
  await p.query("alter table partial_leads add column if not exists updated_at timestamptz not null default now()");
  // No policies: only the owning role (this app) can read the rows, whatever else gets access to the schema.
  await p.query("alter table leads enable row level security");
  await p.query("alter table partial_leads enable row level security");
  ensured = true;
}

export type LeadRecord = {
  name: string;
  phone: string;
  address: string;
  notes?: string | null;
  source_path?: string | null;
};

export const isDbConfigured = () => Boolean(process.env.DATABASE_URL);

/** Insert a lead. Returns true if persisted, false if no DB configured. Throws on DB error. */
export async function insertLead(rec: LeadRecord): Promise<boolean> {
  const p = getPool();
  if (!p) return false;
  await ensureSchema(p);
  await p.query(
    "insert into leads (name, phone, address, notes, source_path) values ($1, $2, $3, $4, $5)",
    [rec.name, rec.phone, rec.address, rec.notes ?? null, rec.source_path ?? null]
  );
  return true;
}
