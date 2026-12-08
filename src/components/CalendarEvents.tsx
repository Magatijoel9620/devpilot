"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { CalendarPlus, Pencil, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

type CalendarEventRow = {
  id: string; title: string; description: string | null; start_at: string;
  end_at: string | null; all_day: boolean; color: string; reminder_minutes: number | null;
};

function localInput(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function formatEventTime(event: CalendarEventRow) {
  if (event.all_day) return "All day";
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(event.start_at));
}

export default function CalendarEvents({ userId, selectedDate, onToast }: {
  userId: string | null; selectedDate: string; onToast: (message: string) => void;
}) {
  const [events, setEvents] = useState<CalendarEventRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<CalendarEventRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [reminderMinutes, setReminderMinutes] = useState("15");

  const refresh = useCallback(async () => {
    if (!supabase || !userId) { setEvents([]); return; }
    setLoading(true); setError("");
    const start = new Date(`${selectedDate}T00:00:00`).toISOString();
    const end = new Date(`${selectedDate}T23:59:59.999`).toISOString();
    const { data, error: queryError } = await supabase.from("calendar_events")
      .select("id,title,description,start_at,end_at,all_day,color,reminder_minutes")
      .eq("owner_id", userId).gte("start_at", start).lte("start_at", end)
      .order("start_at", { ascending: true });
    if (queryError) setError(queryError.message);
    else setEvents((data ?? []) as CalendarEventRow[]);
    setLoading(false);
  }, [selectedDate, userId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const resetForm = () => {
    setEditing(null); setTitle(""); setDescription("");
    setStartAt(`${selectedDate}T09:00`); setEndAt(""); setAllDay(false);
    setReminderMinutes("15"); setError(""); setFormOpen(true);
  };
  const editEvent = (event: CalendarEventRow) => {
    setEditing(event); setTitle(event.title); setDescription(event.description ?? "");
    setStartAt(localInput(event.start_at)); setEndAt(localInput(event.end_at));
    setAllDay(event.all_day); setReminderMinutes(String(event.reminder_minutes ?? 0));
    setError(""); setFormOpen(true);
  };
  const saveEvent = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    if (!supabase || !userId || !title.trim() || !startAt) return;
    const start = new Date(startAt);
    const end = endAt ? new Date(endAt) : null;
    if (Number.isNaN(start.getTime()) || (end && (Number.isNaN(end.getTime()) || end <= start))) {
      setError("Choose a valid end time after the start time."); return;
    }
    setBusy(true); setError("");
    try {
      const payload = {
        owner_id: userId, title: title.trim(), description: description.trim() || null,
        start_at: start.toISOString(), end_at: end?.toISOString() ?? null,
        all_day: allDay, reminder_minutes: Number(reminderMinutes), color: "#66ffc2",
      };
      let eventId = editing?.id;
      if (editing) {
        const { error: updateError } = await supabase.from("calendar_events").update(payload)
          .eq("id", editing.id).eq("owner_id", userId);
        if (updateError) throw updateError;
      } else {
        const { data: created, error: insertError } = await supabase.from("calendar_events")
          .insert(payload).select("id").single();
        if (insertError) throw insertError;
        eventId = created.id;
      }
      if (eventId) {
        const { error: clearReminderError } = await supabase.from("reminders").delete()
          .eq("owner_id", userId).eq("source_type", "calendar").eq("source_id", eventId).eq("status", "pending");
        if (clearReminderError) throw clearReminderError;
        if (Number(reminderMinutes) > 0) {
          const remindAt = new Date(start.getTime() - Number(reminderMinutes) * 60000);
          if (remindAt.getTime() > Date.now()) {
            const { error: reminderError } = await supabase.from("reminders").insert({
              owner_id: userId, title: `Upcoming: ${title.trim()}`,
              description: description.trim() || "Your calendar event is coming up.",
              remind_at: remindAt.toISOString(), channel: "in_app", status: "pending",
              source_type: "calendar", source_id: eventId, metadata: { date: start.toISOString().slice(0, 10) },
            });
            if (reminderError) throw reminderError;
          }
        }
      }
      setFormOpen(false); await refresh();
      onToast(editing ? "Calendar event updated." : "Calendar event created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Calendar event could not be saved.");
    } finally { setBusy(false); }
  };
  const deleteEvent = async (event: CalendarEventRow) => {
    if (!supabase || !userId || !window.confirm(`Delete “${event.title}”?`)) return;
    const { error: deleteError } = await supabase.from("calendar_events").delete()
      .eq("id", event.id).eq("owner_id", userId);
    if (deleteError) { setError(deleteError.message); return; }
    const { error: reminderError } = await supabase.from("reminders").delete()
      .eq("owner_id", userId).eq("source_type", "calendar").eq("source_id", event.id).eq("status", "pending");
    if (reminderError) { setError(reminderError.message); return; }
    setEvents((items) => items.filter((item) => item.id !== event.id));
    onToast("Calendar event deleted.");
  };

  return <section className="calendar-events-panel panel">
    <div className="calendar-events-heading"><div><h2>Calendar events</h2><p>Appointments and milestones alongside your task deadlines.</p></div>
      <button className="btn btn-secondary" onClick={resetForm}><CalendarPlus size={14} /> Add event</button></div>
    {error && !formOpen && <p className="calendar-event-error" role="alert">{error}</p>}
    {loading ? <p className="calendar-events-empty">Loading events…</p> : events.length === 0 ?
      <div className="calendar-events-empty"><CalendarPlus size={18}/><span>No events on this date yet.</span></div> :
      <div className="calendar-event-list">{events.map((event) => <article className="calendar-event-row" key={event.id}>
        <span className="calendar-event-marker" style={{ background: event.color }}/>
        <div className="calendar-event-copy"><strong>{event.title}</strong><span>{formatEventTime(event)}{event.end_at ? ` – ${new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit"}).format(new Date(event.end_at))}` : ""}</span>{event.description && <p>{event.description}</p>}</div>
        <button className="notification-icon-action" onClick={() => editEvent(event)} aria-label={`Edit ${event.title}`} title="Edit"><Pencil size={13}/></button>
        <button className="notification-icon-action" onClick={() => void deleteEvent(event)} aria-label={`Delete ${event.title}`} title="Delete"><Trash2 size={13}/></button>
      </article>)}</div>}
    {formOpen && <div className="calendar-event-modal-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
      <form className="calendar-event-modal" role="dialog" aria-modal="true" aria-labelledby="calendar-event-title" onSubmit={saveEvent}>
        <header><div><h3 id="calendar-event-title">{editing ? "Edit calendar event" : "New calendar event"}</h3><p>{selectedDate}</p></div><button type="button" className="icon-btn" onClick={() => setFormOpen(false)} aria-label="Close"><X size={16}/></button></header>
        <label>Event title<input required maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Client meeting"/></label>
        <label>Details<textarea rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional notes"/></label>
        <label>Starts<input required type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)}/></label>
        <label>Ends (optional)<input type="datetime-local" value={endAt} min={startAt} onChange={(e) => setEndAt(e.target.value)}/></label>
        <label>Reminder<select value={reminderMinutes} onChange={(e) => setReminderMinutes(e.target.value)}><option value="0">No reminder</option><option value="5">5 minutes before</option><option value="15">15 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option><option value="1440">1 day before</option></select></label>
        <label className="calendar-event-check"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)}/> All-day event</label>
        {error && <p className="calendar-event-error" role="alert">{error}</p>}
        <footer><button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Create event"}</button></footer>
      </form>
    </div>}
  </section>;
}
