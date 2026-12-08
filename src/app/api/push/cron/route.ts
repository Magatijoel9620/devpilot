import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DueReminder = {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  remind_at: string;
  source_type: string | null;
  source_id: string | null;
  metadata: Record<string, unknown> | null;
};
type Settings = {
  owner_id: string;
  push_enabled: boolean;
  push_enabled_at: string | null;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string | null;
};
type Notification = {
  id: string;
  title: string;
  body: string;
  source_type: string;
  source_id: string | null;
  metadata: Record<string, unknown> | null;
};

function isQuietNow(settings: Settings) {
  if (!settings.quiet_hours_enabled) return false;
  const start = (settings.quiet_hours_start || "22:00").slice(0, 5);
  const end = (settings.quiet_hours_end || "08:00").slice(0, 5);
  if (start === end) return false;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: settings.timezone || "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const current = `${parts.find((part) => part.type === "hour")?.value || "00"}:${parts.find((part) => part.type === "minute")?.value || "00"}`;
    return start < end ? current >= start && current < end : current >= start || current < end;
  } catch { return false; }
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@example.com";
  if (!url || !serviceKey) return NextResponse.json({ error: "Server database credentials are missing." }, { status: 503 });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date().toISOString();

  // Scheduled reminders are promoted to notifications even when the PWA is closed.
  const { data: dueRows, error: dueError } = await admin.from("reminders")
    .select("id,owner_id,title,description,remind_at,source_type,source_id,metadata")
    .eq("status", "pending").lte("remind_at", now).order("remind_at", { ascending: true }).limit(200);
  if (dueError) return NextResponse.json({ error: "Could not load due reminders." }, { status: 500 });
  let remindersProcessed = 0;
  const allowedSources = new Set(["system", "reminder", "task", "project", "inbox", "calendar"]);
  for (const reminder of (dueRows ?? []) as DueReminder[]) {
    const source = reminder.source_type && allowedSources.has(reminder.source_type) ? reminder.source_type : "reminder";
    const { error: notificationError } = await admin.from("notifications").upsert({
      owner_id: reminder.owner_id,
      event_key: `reminder:${reminder.id}`,
      category: "reminder",
      title: reminder.title || "Reminder",
      body: reminder.description || "A reminder you scheduled is due.",
      source_type: source,
      source_id: reminder.source_id || reminder.id,
      metadata: { ...(reminder.metadata || {}), remind_at: reminder.remind_at },
    }, { onConflict: "owner_id,event_key", ignoreDuplicates: true });
    if (notificationError) continue;
    const { error: updateError } = await admin.from("reminders").update({ status: "sent" })
      .eq("id", reminder.id).eq("owner_id", reminder.owner_id).eq("status", "pending");
    if (!updateError) remindersProcessed += 1;
  }

  if (!publicKey || !privateKey) {
    return NextResponse.json({ remindersProcessed, pushSent: 0, skipped: "vapid_not_configured" });
  }
  const { data: settingsRows, error: settingsError } = await admin.from("user_settings")
    .select("owner_id,push_enabled,push_enabled_at,quiet_hours_enabled,quiet_hours_start,quiet_hours_end,timezone")
    .eq("push_enabled", true).limit(500);
  if (settingsError) return NextResponse.json({ error: "Could not load push preferences.", remindersProcessed }, { status: 500 });
  webpush.setVapidDetails(subject, publicKey, privateKey);
  let pushSent = 0;
  let pushFailed = 0;
  const fallbackCutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();

  for (const settings of (settingsRows ?? []) as Settings[]) {
    if (isQuietNow(settings)) continue;
    const { data: subscriptions, error: subscriptionError } = await admin.from("push_subscriptions")
      .select("id,endpoint,p256dh,auth").eq("owner_id", settings.owner_id);
    if (subscriptionError || !subscriptions?.length) continue;
    const { data: notifications, error: notificationError } = await admin.from("notifications")
      .select("id,title,body,source_type,source_id,metadata")
      .eq("owner_id", settings.owner_id).is("dismissed_at", null).is("push_sent_at", null)
      .gte("created_at", settings.push_enabled_at || fallbackCutoff).order("created_at", { ascending: true }).limit(20);
    if (notificationError || !notifications?.length) continue;

    for (const notification of notifications as Notification[]) {
      const attemptedAt = new Date().toISOString();
      const { data: claimed } = await admin.from("notifications").update({ push_attempted_at: attemptedAt })
        .eq("id", notification.id).eq("owner_id", settings.owner_id).is("push_attempted_at", null).select("id").maybeSingle();
      if (!claimed) continue;
      let delivered = 0;
      for (const subscription of subscriptions) {
        try {
          await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify({
            title: notification.title,
            body: notification.body,
            url: "/",
            source_type: notification.source_type,
            source_id: notification.source_id,
            metadata: notification.metadata || {},
          }));
          delivered += 1;
          pushSent += 1;
        } catch (cause) {
          pushFailed += 1;
          const statusCode = (cause as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) await admin.from("push_subscriptions").delete().eq("id", subscription.id).eq("owner_id", settings.owner_id);
        }
      }
      if (delivered) await admin.from("notifications").update({ push_sent_at: new Date().toISOString(), push_error: null }).eq("id", notification.id).eq("owner_id", settings.owner_id);
      else await admin.from("notifications").update({ push_error: "Delivery failed. Check the push credentials and device subscription." }).eq("id", notification.id).eq("owner_id", settings.owner_id);
    }
  }
  return NextResponse.json({ remindersProcessed, pushSent, pushFailed });
}
