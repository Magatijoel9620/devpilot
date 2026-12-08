import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type NotificationRow = {
  id: string;
  title: string;
  body: string;
  source_type: string;
  source_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};
type DeliverySettings = {
  push_enabled: boolean;
  push_enabled_at: string | null;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string | null;
};

function isQuietNow(settings: DeliverySettings) {
  if (!settings.quiet_hours_enabled) return false;
  const start = (settings.quiet_hours_start || "22:00").slice(0, 5);
  const end = (settings.quiet_hours_end || "08:00").slice(0, 5);
  if (start === end) return false;
  let current = "";
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: settings.timezone || "UTC",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const hour = parts.find((part) => part.type === "hour")?.value || "00";
    const minute = parts.find((part) => part.type === "minute")?.value || "00";
    current = `${hour}:${minute}`;
  } catch {
    return false;
  }
  return start < end ? current >= start && current < end : current >= start || current < end;
}

function notificationUrl(item: NotificationRow) {
  const metadata = item.metadata || {};
  const supplied = metadata.action_url;
  if (typeof supplied === "string" && supplied.startsWith("/") && !supplied.startsWith("//")) return supplied;
  return "/";
}

export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@example.com";
  if (!token) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!url || !anonKey || !serviceKey || !publicKey || !privateKey) {
    return NextResponse.json({ error: "Push delivery is not configured on this deployment." }, { status: 503 });
  }

  const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Invalid session." }, { status: 401 });
  const ownerId = authData.user.id;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: settingsData, error: settingsError } = await admin.from("user_settings")
    .select("push_enabled,push_enabled_at,quiet_hours_enabled,quiet_hours_start,quiet_hours_end,timezone")
    .eq("owner_id", ownerId).maybeSingle();
  if (settingsError) return NextResponse.json({ error: "Could not read delivery preferences." }, { status: 500 });
  const settings = (settingsData || {}) as DeliverySettings;
  if (!settings.push_enabled) return NextResponse.json({ sent: 0, skipped: "push_disabled" });
  if (isQuietNow(settings)) return NextResponse.json({ sent: 0, skipped: "quiet_hours" });

  const { data: subscriptions, error: subscriptionError } = await admin.from("push_subscriptions")
    .select("id,endpoint,p256dh,auth").eq("owner_id", ownerId);
  if (subscriptionError) return NextResponse.json({ error: "Could not load push subscriptions." }, { status: 500 });
  if (!subscriptions?.length) return NextResponse.json({ sent: 0, skipped: "no_subscriptions" });

  const deliveryStart = settings.push_enabled_at || new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: notifications, error: notificationError } = await admin.from("notifications")
    .select("id,title,body,source_type,source_id,metadata,created_at")
    .eq("owner_id", ownerId).is("dismissed_at", null).is("push_sent_at", null)
    .gte("created_at", deliveryStart).order("created_at", { ascending: true }).limit(20);
  if (notificationError) return NextResponse.json({ error: "Could not load pending notifications." }, { status: 500 });
  if (!notifications?.length) return NextResponse.json({ sent: 0 });

  webpush.setVapidDetails(subject, publicKey, privateKey);
  let sent = 0;
  let failed = 0;
  for (const item of notifications as NotificationRow[]) {
    const now = new Date().toISOString();
    const { data: claimed, error: claimError } = await admin.from("notifications")
      .update({ push_attempted_at: now }).eq("id", item.id).eq("owner_id", ownerId)
      .is("push_attempted_at", null).select("id").maybeSingle();
    if (claimError || !claimed) continue;
    const payload = JSON.stringify({
      title: item.title,
      body: item.body,
      url: notificationUrl(item),
      source_type: item.source_type,
      source_id: item.source_id,
      metadata: item.metadata || {},
    });
    let itemSent = 0;
    for (const subscription of subscriptions) {
      try {
        await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, payload);
        sent += 1;
        itemSent += 1;
      } catch (cause) {
        failed += 1;
        const statusCode = (cause as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", subscription.id).eq("owner_id", ownerId);
        }
      }
    }
    if (itemSent > 0) {
      await admin.from("notifications").update({ push_sent_at: new Date().toISOString(), push_error: null }).eq("id", item.id).eq("owner_id", ownerId);
    } else {
      await admin.from("notifications").update({ push_error: "Delivery failed. Check the push credentials and device subscription." }).eq("id", item.id).eq("owner_id", ownerId);
    }
  }
  return NextResponse.json({ sent, failed });
}
