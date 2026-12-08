"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowUpRight, Bell, BellRing, CalendarClock, Check, CheckCheck, Clock3, Plus,
  RefreshCw, Trash2, X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type NotificationRow = {
  id: string;
  category: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
  dismissed_at: string | null;
  source_type: string;
  source_id: string | null;
  metadata: Record<string, unknown> | null;
};
type ReminderRow = {
  id: string;
  title: string;
  description: string | null;
  remind_at: string;
  status: string;
  source_type?: string | null;
  source_id?: string | null;
  metadata?: Record<string, unknown> | null;
};
type Filter = "all" | "unread" | "reminders";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(new Date(value));
}

function localDateTimeMinimum() {
  const date = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return date.toISOString().slice(0, 16);
}

export default function NotificationCenter({
  open,
  userId,
  onClose,
  onToast,
  onUnreadChange,
  onOpenNotification,
}: {
  open: boolean;
  userId: string | null;
  onClose: () => void;
  onToast: (message: string) => void;
  onUnreadChange: (count: number) => void;
  onOpenNotification: (item: NotificationRow) => void;
}) {
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [remindAt, setRemindAt] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async (announceDue = false) => {
    if (!supabase || !userId) return;
    setLoading(true);
    setError("");
    try {
      const now = new Date().toISOString();
      const { data: due, error: dueError } = await supabase
        .from("reminders")
        .select("id,title,description,remind_at,source_type,source_id,metadata")
        .eq("owner_id", userId)
        .eq("status", "pending")
        .lte("remind_at", now)
        .order("remind_at", { ascending: true })
        .limit(30);
      if (dueError) throw dueError;

      let createdCount = 0;
      for (const reminder of due ?? []) {
        const { data: inserted, error: insertError } = await supabase
          .from("notifications")
          .insert({
            owner_id: userId,
            event_key: `reminder:${reminder.id}`,
            category: "reminder",
            title: reminder.title || "Reminder",
            body: reminder.description || "A reminder you scheduled is due.",
            source_type: reminder.source_type || "reminder",
            source_id: reminder.source_id || reminder.id,
            metadata: { ...(reminder.metadata ?? {}), remind_at: reminder.remind_at },
          })
          .select("id");
        if (insertError && insertError.code !== "23505") throw insertError;
        if (inserted?.length) createdCount += 1;
        const { error: updateError } = await supabase
          .from("reminders")
          .update({ status: "sent" })
          .eq("id", reminder.id)
          .eq("owner_id", userId)
          .eq("status", "pending");
        if (updateError) throw updateError;
      }

      const [notificationResult, reminderResult] = await Promise.all([
        supabase
          .from("notifications")
          .select("id,category,title,body,created_at,read_at,dismissed_at,source_type,source_id,metadata")
          .eq("owner_id", userId)
          .is("dismissed_at", null)
          .order("created_at", { ascending: false })
          .limit(80),
        supabase
          .from("reminders")
          .select("id,title,description,remind_at,status")
          .eq("owner_id", userId)
          .eq("status", "pending")
          .order("remind_at", { ascending: true })
          .limit(30),
      ]);
      if (notificationResult.error) throw notificationResult.error;
      if (reminderResult.error) throw reminderResult.error;
      const nextNotifications = (notificationResult.data ?? []) as NotificationRow[];
      setNotifications(nextNotifications);
      setReminders((reminderResult.data ?? []) as ReminderRow[]);
      onUnreadChange(nextNotifications.filter((item) => !item.read_at).length);
      // The server dispatches only recent, unsent notifications and enforces quiet hours.
      // A failed push never blocks the in-app notification centre.
      if (nextNotifications.length > 0) {
        void supabase.auth.getSession().then(({ data: sessionData }) => {
          const accessToken = sessionData.session?.access_token;
          if (!accessToken) return;
          return fetch("/api/push/dispatch", {
            method: "POST",
            headers: { Authorization: `Bearer ${accessToken}` },
          }).catch(() => undefined);
        });
      }
      if (announceDue && createdCount > 0) {
        onToast(createdCount === 1 ? "A scheduled reminder is due." : `${createdCount} scheduled reminders are due.`);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Notifications could not be loaded.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [onToast, onUnreadChange, userId]);

  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      setReminders([]);
      onUnreadChange(0);
      return;
    }
    void refresh(true);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh(true);
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [onUnreadChange, refresh, userId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  const unreadCount = notifications.filter((item) => !item.read_at).length;
  const visibleNotifications = useMemo(() => notifications.filter((item) => {
    if (filter === "unread") return !item.read_at;
    if (filter === "reminders") return item.category === "reminder";
    return true;
  }), [filter, notifications]);

  const createReminder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !userId || !title.trim() || !remindAt) return;
    const scheduled = new Date(remindAt);
    if (Number.isNaN(scheduled.getTime()) || scheduled.getTime() <= Date.now()) {
      setError("Choose a reminder time in the future.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: insertError } = await supabase.from("reminders").insert({
        owner_id: userId,
        title: title.trim(),
        description: description.trim() || null,
        remind_at: scheduled.toISOString(),
        channel: "in_app",
        status: "pending",
      });
      if (insertError) throw insertError;
      setTitle("");
      setDescription("");
      setRemindAt("");
      setComposerOpen(false);
      onToast("Reminder scheduled.");
      await refresh(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not schedule reminder.");
    } finally {
      setBusy(false);
    }
  };

  const markRead = async (notificationId: string) => {
    if (!supabase || !userId) return;
    const now = new Date().toISOString();
    const { error: updateError } = await supabase.from("notifications")
      .update({ read_at: now }).eq("id", notificationId).eq("owner_id", userId);
    if (updateError) { setError(updateError.message); return; }
    setNotifications((items) => items.map((item) => item.id === notificationId ? { ...item, read_at: now } : item));
    onUnreadChange(Math.max(0, unreadCount - (notifications.find((item) => item.id === notificationId)?.read_at ? 0 : 1)));
  };

  const markAllRead = async () => {
    if (!supabase || !userId || unreadCount === 0) return;
    setBusy(true);
    const now = new Date().toISOString();
    const { error: updateError } = await supabase.from("notifications")
      .update({ read_at: now }).eq("owner_id", userId).is("read_at", null).is("dismissed_at", null);
    setBusy(false);
    if (updateError) { setError(updateError.message); return; }
    setNotifications((items) => items.map((item) => ({ ...item, read_at: item.read_at ?? now })));
    onUnreadChange(0);
    onToast("All notifications marked as read.");
  };

  const dismissNotification = async (notificationId: string) => {
    if (!supabase || !userId) return;
    const { error: updateError } = await supabase.from("notifications")
      .update({ dismissed_at: new Date().toISOString() }).eq("id", notificationId).eq("owner_id", userId);
    if (updateError) { setError(updateError.message); return; }
    const wasUnread = !notifications.find((item) => item.id === notificationId)?.read_at;
    setNotifications((items) => items.filter((item) => item.id !== notificationId));
    if (wasUnread) onUnreadChange(Math.max(0, unreadCount - 1));
  };

  const cancelReminder = async (reminderId: string) => {
    if (!supabase || !userId) return;
    const { error: updateError } = await supabase.from("reminders")
      .update({ status: "dismissed" }).eq("id", reminderId).eq("owner_id", userId).eq("status", "pending");
    if (updateError) { setError(updateError.message); return; }
    setReminders((items) => items.filter((item) => item.id !== reminderId));
    onToast("Reminder cancelled.");
  };

  if (!open) return null;

  return (
    <div className="notification-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="notification-panel" role="dialog" aria-modal="true" aria-labelledby="notification-title">
        <header className="notification-header">
          <div className="notification-heading-icon"><BellRing size={18} /></div>
          <div className="notification-heading-copy">
            <h2 id="notification-title">Notifications</h2>
            <p>{unreadCount ? `${unreadCount} unread updates` : "You're all caught up"}</p>
          </div>
          <button className="icon-btn notification-close" onClick={onClose} aria-label="Close notifications"><X size={17} /></button>
        </header>

        <div className="notification-toolbar">
          <div className="notification-filters" role="tablist" aria-label="Notification filters">
            {(["all", "unread", "reminders"] as Filter[]).map((item) => (
              <button key={item} role="tab" aria-selected={filter === item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>
                {item === "all" ? "All" : item === "unread" ? "Unread" : "Reminders"}
              </button>
            ))}
          </div>
          <button className="notification-text-action" onClick={markAllRead} disabled={!unreadCount || busy}><CheckCheck size={13} /> Mark all read</button>
        </div>

        {error && <div className="notification-error" role="alert">{error}</div>}

        <div className="notification-scroll">
          {filter !== "unread" && reminders.length > 0 && (
            <section className="notification-reminder-section">
              <div className="notification-section-title"><span>UPCOMING REMINDERS</span><span>{reminders.length}</span></div>
              {reminders.map((reminder) => (
                <article className="notification-reminder" key={reminder.id}>
                  <span className="notification-reminder-icon"><CalendarClock size={15} /></span>
                  <div className="notification-reminder-copy"><strong>{reminder.title}</strong>{reminder.description && <p>{reminder.description}</p>}<time>{formatDate(reminder.remind_at)}</time></div>
                  <button className="notification-icon-action" onClick={() => cancelReminder(reminder.id)} title="Cancel reminder" aria-label={`Cancel ${reminder.title}`}><Trash2 size={14} /></button>
                </article>
              ))}
            </section>
          )}

          <div className="notification-section-title"><span>{filter === "unread" ? "UNREAD" : filter === "reminders" ? "REMINDER HISTORY" : "RECENT ACTIVITY"}</span><span>{visibleNotifications.length}</span></div>
          {loading && notifications.length === 0 ? (
            <div className="notification-empty"><RefreshCw size={19} className="notification-spin" /><p>Checking for updates…</p></div>
          ) : visibleNotifications.length === 0 ? (
            <div className="notification-empty"><Bell size={22} /><strong>{filter === "unread" ? "No unread notifications" : filter === "reminders" ? "No reminder notifications yet" : "Nothing new"}</strong><p>Scheduled reminders will appear here when they become due.</p></div>
          ) : visibleNotifications.map((item) => (
            <article className={`notification-item ${item.read_at ? "is-read" : "is-unread"}`} key={item.id}>
              <span className="notification-item-dot" />
              <div className="notification-item-content">
                <div className="notification-item-meta"><span>{item.category === "reminder" ? "REMINDER" : item.category.toUpperCase()}</span><time>{formatDate(item.created_at)}</time></div>
                <strong>{item.title}</strong>
                <p>{item.body}</p>
                <div className="notification-item-actions">
                  {["task", "inbox", "project", "calendar"].includes(item.source_type) && <button onClick={() => { if (!item.read_at) void markRead(item.id); onOpenNotification(item); }}><ArrowUpRight size={13} /> Open</button>}
                  {!item.read_at && <button onClick={() => void markRead(item.id)}><Check size={13} /> Mark read</button>}
                  <button onClick={() => void dismissNotification(item.id)}><X size={13} /> Dismiss</button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {composerOpen ? (
          <form className="notification-composer" onSubmit={createReminder}>
            <div className="notification-composer-heading"><strong>Schedule a reminder</strong><button type="button" className="notification-icon-action" onClick={() => setComposerOpen(false)} aria-label="Close reminder form"><X size={15} /></button></div>
            <label>What should DevPilot remind you about?<input autoFocus maxLength={140} required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Review the release checklist" /></label>
            <label>Additional detail <textarea rows={2} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional context" /></label>
            <label>Remind me at<input type="datetime-local" required min={localDateTimeMinimum()} value={remindAt} onChange={(event) => setRemindAt(event.target.value)} /></label>
            <button className="btn btn-primary notification-submit" type="submit" disabled={busy}>{busy ? "Scheduling…" : "Schedule reminder"}</button>
          </form>
        ) : (
          <footer className="notification-footer"><span><Clock3 size={13} /> In-app reminders · checks every 30 seconds</span><button className="btn btn-primary" onClick={() => setComposerOpen(true)}><Plus size={14} /> New reminder</button></footer>
        )}
      </section>
    </div>
  );
}
