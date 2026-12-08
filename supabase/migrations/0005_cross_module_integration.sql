-- DevPilot Phase 3: cross-module calendar and notification integration.
-- Apply after 0004_notification_foundation.sql. Existing snapshot persistence remains canonical for tasks/projects.

create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 180),
  description text,
  start_at timestamptz not null,
  end_at timestamptz,
  all_day boolean not null default false,
  color text not null default '#66ffc2',
  reminder_minutes integer not null default 0 check (reminder_minutes in (0,5,15,30,60,1440)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_valid_range check (end_at is null or end_at > start_at)
);

create index if not exists calendar_events_owner_start_idx
  on public.calendar_events(owner_id, start_at);

alter table public.calendar_events enable row level security;
drop policy if exists owner_select on public.calendar_events;
create policy owner_select on public.calendar_events for select to authenticated
  using (owner_id = (select auth.uid()));
drop policy if exists owner_insert on public.calendar_events;
create policy owner_insert on public.calendar_events for insert to authenticated
  with check (owner_id = (select auth.uid()));
drop policy if exists owner_update on public.calendar_events;
create policy owner_update on public.calendar_events for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists owner_delete on public.calendar_events;
create policy owner_delete on public.calendar_events for delete to authenticated
  using (owner_id = (select auth.uid()));
grant select, insert, update, delete on public.calendar_events to authenticated;

alter table public.reminders
  add column if not exists source_type text,
  add column if not exists source_id text,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create index if not exists reminders_owner_source_pending_idx
  on public.reminders(owner_id, source_type, source_id)
  where status = 'pending' and source_type is not null;

-- Generic source metadata supports snapshot task/project IDs without introducing
-- foreign keys to the separate relational task/project tables.
create index if not exists notifications_owner_source_idx
  on public.notifications(owner_id, source_type, source_id)
  where dismissed_at is null;
