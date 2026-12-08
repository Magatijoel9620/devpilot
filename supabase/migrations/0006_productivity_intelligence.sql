-- DevPilot Phase 4: activity history for snapshot-backed workspace entities.
-- Task/project data remains canonical in workspace_snapshots. This table stores
-- an owner-scoped audit trail and deliberately uses text entity IDs (no FK).

create table if not exists public.workspace_activity (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('task','project','session','workspace')),
  entity_id text,
  event_type text not null check (length(trim(event_type)) between 1 and 80),
  summary text not null check (length(trim(summary)) between 1 and 240),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  occurred_at timestamptz not null default now()
);

create index if not exists workspace_activity_owner_occurred_idx
  on public.workspace_activity(owner_id, occurred_at desc);
create index if not exists workspace_activity_owner_entity_idx
  on public.workspace_activity(owner_id, entity_type, entity_id, occurred_at desc);

alter table public.workspace_activity enable row level security;
drop policy if exists owner_select on public.workspace_activity;
create policy owner_select on public.workspace_activity for select to authenticated
  using (owner_id = (select auth.uid()));
drop policy if exists owner_insert on public.workspace_activity;
create policy owner_insert on public.workspace_activity for insert to authenticated
  with check (owner_id = (select auth.uid()));

grant select, insert on public.workspace_activity to authenticated;
