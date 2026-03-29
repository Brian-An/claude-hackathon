-- Agent memory table for ClaimPilot
-- Each session gets one memory row that the AI reads/writes via tool calls.

create table if not exists agent_memory (
  session_id text primary key,
  content text not null,
  collected_profile jsonb not null default '{}'::jsonb,
  is_intake_complete boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Index for quick lookups by session
create index if not exists idx_agent_memory_updated_at on agent_memory (updated_at desc);

-- RLS: allow all operations for now (anon key). Tighten later with auth.
alter table agent_memory enable row level security;

create policy "Allow all operations on agent_memory"
  on agent_memory for all
  using (true)
  with check (true);
