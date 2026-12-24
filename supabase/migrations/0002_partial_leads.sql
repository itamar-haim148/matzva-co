-- Abandoned-form drafts (name + phone typed, form not submitted).
create table if not exists partial_leads (
  id         text primary key,
  name       text not null,
  phone      text not null,
  phone_key  text not null,
  fields     jsonb not null default '{}',
  page       text,
  status     text not null default 'partial', -- partial | sending | sent | done | failed
  attempts   int not null default 0,
  due_at     timestamptz not null,
  created_at timestamptz not null default now()
);
alter table partial_leads enable row level security;
alter table partial_leads add column if not exists updated_at timestamptz not null default now();
