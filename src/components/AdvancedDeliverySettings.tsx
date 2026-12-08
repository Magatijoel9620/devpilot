"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, Clock3, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

type DeliveryPreferences = {
  push_enabled: boolean;
  push_enabled_at: string | null;
  smart_reminders_enabled: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
};

function decodeVapidKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

export default function AdvancedDeliverySettings({
  userId,
  onToast,
}: {
  userId: string | null;
  onToast: (message: string) => void;
}) {
  const [settings, setSettings] = useState<DeliveryPreferences>({
    push_enabled: false,
    push_enabled_at: null,
    smart_reminders_enabled: false,
    quiet_hours_enabled: false,
    quiet_hours_start: "22:00",
    quiet_hours_end: "08:00",
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(false);
  const [deviceSubscribed, setDeviceSubscribed] = useState(false);
  const [pushStatus, setPushStatus] = useState("Push is not enabled on this device.");
  const [error, setError] = useState("");

  useEffect(() => {
    setPushSupported(typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window);
    setPushConfigured(Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!supabase || !userId) {
      setLoading(false);
      setDeviceSubscribed(false);
      setPushStatus("Push is not enabled on this device.");
      setSettings({ push_enabled: false, push_enabled_at: null, smart_reminders_enabled: false, quiet_hours_enabled: false, quiet_hours_start: "22:00", quiet_hours_end: "08:00" });
      return;
    }
    setLoading(true);
    setSettings({ push_enabled: false, push_enabled_at: null, smart_reminders_enabled: false, quiet_hours_enabled: false, quiet_hours_start: "22:00", quiet_hours_end: "08:00" });
    setDeviceSubscribed(false);
    setError("");
    void supabase.from("user_settings")
      .select("push_enabled,push_enabled_at,smart_reminders_enabled,quiet_hours_enabled,quiet_hours_start,quiet_hours_end")
      .eq("owner_id", userId).maybeSingle()
      .then(
        ({ data, error: queryError }) => {
          if (cancelled) return;
          if (queryError) setError(queryError.message);
          else if (data) setSettings((current) => ({
            ...current,
            push_enabled: Boolean(data.push_enabled),
            push_enabled_at: data.push_enabled_at ?? null,
            smart_reminders_enabled: Boolean(data.smart_reminders_enabled),
            quiet_hours_enabled: Boolean(data.quiet_hours_enabled),
            quiet_hours_start: data.quiet_hours_start?.slice(0, 5) || "22:00",
            quiet_hours_end: data.quiet_hours_end?.slice(0, 5) || "08:00",
          }));
          setLoading(false);
        },
        (cause: unknown) => {
          if (cancelled) return;
          setError(cause instanceof Error ? cause.message : "Could not load delivery settings.");
          setLoading(false);
        },
      );
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    if (!settings.push_enabled || !pushSupported) {
      if (!settings.push_enabled) setDeviceSubscribed(false);
      setPushStatus(settings.push_enabled ? "This browser does not support web push." : "Push is not enabled on this device.");
      return;
    }
    void navigator.serviceWorker.ready.then(async (registration) => {
      const subscription = await registration.pushManager.getSubscription();
      if (cancelled) return;
      setDeviceSubscribed(Boolean(subscription));
      setPushStatus(subscription ? "This device is subscribed to push notifications." : "Push is enabled for your account, but this device is not subscribed.");
    }).catch(() => { if (!cancelled) setPushStatus("The service worker is not ready yet."); });
    return () => { cancelled = true; };
  }, [pushSupported, settings.push_enabled]);

  const save = useCallback(async (patch: Partial<DeliveryPreferences>) => {
    if (!supabase || !userId) return false;
    setBusy(true); setError("");
    const next = { ...settings, ...patch };
    const { error: saveError } = await supabase.from("user_settings").upsert({ owner_id: userId, ...next }, { onConflict: "owner_id" });
    setBusy(false);
    if (saveError) { setError(saveError.message); return false; }
    setSettings(next);
    return true;
  }, [settings, userId]);

  const subscribePush = async () => {
    if (!supabase || !userId) { setError("Sign in before enabling push notifications."); return; }
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) { setError("Add NEXT_PUBLIC_VAPID_PUBLIC_KEY to your environment before enabling push."); return; }
    if (!pushSupported) { setError("This browser does not support push notifications. Try an installed PWA in a supported browser."); return; }
    setBusy(true); setError("");
    try {
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission was not granted.");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeVapidKey(publicKey) as BufferSource });
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error("The browser returned an incomplete push subscription.");
      const { error: insertError } = await supabase.from("push_subscriptions").upsert({
        owner_id: userId,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        expiration_time: json.expirationTime ? new Date(json.expirationTime).toISOString() : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "endpoint" });
      if (insertError) throw insertError;
      const enabledAt = settings.push_enabled ? settings.push_enabled_at : new Date().toISOString();
      const saved = await save({ push_enabled: true, push_enabled_at: enabledAt });
      if (!saved) throw new Error("The device subscribed, but the account preference could not be saved.");
      setDeviceSubscribed(true);
      setPushStatus("This device is subscribed to push notifications.");
      onToast("Push notifications enabled for this device.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not enable push notifications.");
    } finally { setBusy(false); }
  };

  const disablePush = async () => {
    if (!supabase || !userId) return;
    setBusy(true); setError("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const endpoint = subscription.endpoint;
        const { error: deleteError } = await supabase.from("push_subscriptions").delete().eq("owner_id", userId).eq("endpoint", endpoint);
        if (deleteError) throw deleteError;
        await subscription.unsubscribe();
      }
      const { data: remaining, error: remainingError } = await supabase.from("push_subscriptions").select("id").eq("owner_id", userId);
      if (remainingError) throw remainingError;
      const saved = await save({ push_enabled: Boolean(remaining?.length), push_enabled_at: remaining?.length ? settings.push_enabled_at : null });
      if (!saved) throw new Error("The device was unsubscribed, but the account preference could not be saved.");
      setDeviceSubscribed(false);
      setPushStatus(remaining?.length ? "This device is unsubscribed. Other registered devices can still receive push." : "Push notifications are disabled for this account.");
      onToast("Push notifications removed from this device.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not disable push notifications."); }
    finally { setBusy(false); }
  };


  return <section className="panel settings-panel advanced-delivery-panel">
    <div className="panel-heading"><div><h2>Notifications & delivery</h2><p>Choose when DevPilot can reach you and how it helps you stay ahead.</p></div><BellRing size={18} className="muted-icon" /></div>
    <div className="settings-category-label">PUSH NOTIFICATIONS</div>
    <div className="setting-row advanced-setting-row"><div><strong>Push on this device</strong><p role="status" aria-live="polite">{pushStatus}{!pushConfigured ? " Add VAPID keys to the deployment environment to activate browser push." : ""}</p></div>
      <button className="btn btn-secondary" disabled={loading || busy || !userId || !pushSupported || !pushConfigured} onClick={() => void (deviceSubscribed ? disablePush() : subscribePush())}>{deviceSubscribed ? "Remove this device" : "Enable on this device"}</button></div>
    <div className="settings-category-label">SMART REMINDERS</div>
    <div className="setting-row"><div><strong>Suggest tomorrow reminders</strong><p>Automatically schedule one 9:00 AM in-app reminder for each open task due tomorrow. Existing reminders are not duplicated.</p></div><button className={`preference-switch ${settings.smart_reminders_enabled ? "is-on" : ""}`} role="switch" aria-label="Smart reminders" aria-checked={settings.smart_reminders_enabled} disabled={loading || busy || !userId} onClick={() => void save({ smart_reminders_enabled: !settings.smart_reminders_enabled })}><span /></button></div>
    <div className="settings-category-label">QUIET HOURS</div>
    <div className="setting-row"><div><strong>Pause push delivery</strong><p>Push messages wait until quiet hours end. In-app reminders and the notification centre continue to work.</p></div><button className={`preference-switch ${settings.quiet_hours_enabled ? "is-on" : ""}`} role="switch" aria-label="Quiet hours" aria-checked={settings.quiet_hours_enabled} disabled={loading || busy || !userId} onClick={() => void save({ quiet_hours_enabled: !settings.quiet_hours_enabled })}><span /></button></div>
    <div className="quiet-hours-fields"><label>Start<input type="time" value={settings.quiet_hours_start} disabled={loading || busy || !userId} onChange={(event) => setSettings((current) => ({ ...current, quiet_hours_start: event.target.value }))} onBlur={() => void save({ quiet_hours_start: settings.quiet_hours_start })} /></label><span aria-hidden="true">to</span><label>End<input type="time" value={settings.quiet_hours_end} disabled={loading || busy || !userId} onChange={(event) => setSettings((current) => ({ ...current, quiet_hours_end: event.target.value }))} onBlur={() => void save({ quiet_hours_end: settings.quiet_hours_end })} /></label></div>
    <p className="delivery-footnote"><Clock3 size={13}/> Quiet hours use the account time zone saved in Regional Preferences.</p>
    {error && <p className="form-message account-message" role="alert">{error}</p>}
    {!userId && <p className="delivery-footnote"><ShieldCheck size={13}/> Sign in to configure account-wide delivery preferences.</p>}
  </section>;
}
