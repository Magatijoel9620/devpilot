-- DevPilot Phase 5: opt-in web push, quiet hours and smart reminder preferences.
-- Apply after 0006_productivity_intelligence.sql.

alter table public.user_settings
  add column if not exists push_enabled boolean not null default false,
  add column if not exists push_enabled_at timestamptz,
  add column if not exists smart_reminders_enabled boolean not null default false,
  add column if not exists quiet_hours_enabled boolean not null default false,
  add column if not exists quiet_hours_start time not null default '22:00',
  add column if not exists quiet_hours_end time not null default '08:00';

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_owner_idx
  on public.push_subscriptions(owner_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists owner_select on public.push_subscriptions;
create policy owner_select on public.push_subscriptions for select to authenticated
  using (owner_id = (select auth.uid()));
drop policy if exists owner_insert on public.push_subscriptions;
create policy owner_insert on public.push_subscriptions for insert to authenticated
  with check (owner_id = (select auth.uid()));
drop policy if exists owner_update on public.push_subscriptions;
create policy owner_update on public.push_subscriptions for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists owner_delete on public.push_subscriptions;
create policy owner_delete on public.push_subscriptions for delete to authenticated
  using (owner_id = (select auth.uid()));
grant select, insert, update, delete on public.push_subscriptions to authenticated;

alter table public.notifications
  add column if not exists push_attempted_at timestamptz,
  add column if not exists push_sent_at timestamptz,
  add column if not exists push_error text;

create index if not exists notifications_owner_push_pending_idx
  on public.notifications(owner_id, created_at)
  where push_sent_at is null and push_attempted_at is null and dismissed_at is null;
