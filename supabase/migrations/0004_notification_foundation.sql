-- DevPilot Phase 2: persistent notification centre and in-app reminders.
-- Apply after 0003_account_profile_preferences.sql (Phase 1).
-- This migration extends the existing reminders table; it does not replace
-- workspace_snapshots or create a second task/project persistence model.

alter table public.reminders
  add column if not exists title text not null default 'Reminder',
  add column if not exists description text,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists reminders_owner_due_pending_idx
  on public.reminders(owner_id, remind_at)
  where status = 'pending';

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null,
  category text not null default 'system'
    check (category in ('system','reminder','task','project','inbox','calendar')),
  title text not null check (length(trim(title)) between 1 and 180),
  body text not null default '',
  source_type text not null default 'system'
    check (source_type in ('system','reminder','task','project','inbox','calendar')),
  source_id text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_owner_event_unique unique (owner_id, event_key)
);

create index if not exists notifications_owner_recent_idx
  on public.notifications(owner_id, created_at desc)
  where dismissed_at is null;
create index if not exists notifications_owner_unread_idx
  on public.notifications(owner_id, created_at desc)
  where read_at is null and dismissed_at is null;

alter table public.notifications enable row level security;
drop policy if exists owner_select on public.notifications;
create policy owner_select on public.notifications
  for select to authenticated
  using (owner_id = (select auth.uid()));
drop policy if exists owner_insert on public.notifications;
create policy owner_insert on public.notifications
  for insert to authenticated
  with check (owner_id = (select auth.uid()));
drop policy if exists owner_update on public.notifications;
create policy owner_update on public.notifications
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
drop policy if exists owner_delete on public.notifications;
create policy owner_delete on public.notifications
  for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select, insert, update, delete on public.notifications to authenticated;
grant select, insert, update, delete on public.reminders to authenticated;
