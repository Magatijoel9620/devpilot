"use client";

import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import type { Task } from "@/lib/types";

function dateKeyInZone(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  return `${tomorrow.getUTCFullYear()}-${String(tomorrow.getUTCMonth() + 1).padStart(2, "0")}-${String(tomorrow.getUTCDate()).padStart(2, "0")}`;
}

function zonedDateTime(dateKey: string, timeZone: string, hour: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day, hour, 0, 0);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
    const represented = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
    guess += target - represented;
  }
  return new Date(guess);
}

export default function SmartReminderScheduler({ userId, tasks, onError }: {
  userId: string | null;
  tasks: Task[];
  onError?: (message: string) => void;
}) {
  const running = useRef(false);
  const lastError = useRef("");

  useEffect(() => {
    if (!userId || !supabase) return;
    let cancelled = false;
    const run = async () => {
      if (running.current || cancelled || !supabase) return;
      running.current = true;
      try {
        const { data: preference, error: preferenceError } = await supabase.from("user_settings")
          .select("smart_reminders_enabled,timezone").eq("owner_id", userId).maybeSingle();
        if (preferenceError) throw preferenceError;
        if (!preference?.smart_reminders_enabled || cancelled) return;
        let timeZone = preference.timezone || "UTC";
        let tomorrowKey = "";
        let remindAt: Date;
        try {
          tomorrowKey = dateKeyInZone(timeZone);
          remindAt = zonedDateTime(tomorrowKey, timeZone, 9);
        } catch {
          timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
          tomorrowKey = dateKeyInZone(timeZone);
          remindAt = zonedDateTime(tomorrowKey, timeZone, 9);
        }
        const dueTomorrow = tasks.filter((task) => task.dueDate === tomorrowKey && !["done", "cancelled"].includes(task.status));
        if (!dueTomorrow.length) return;
        const { data: existing, error: readError } = await supabase.from("reminders")
          .select("source_id").eq("owner_id", userId).eq("source_type", "task").contains("metadata", { smart: true });
        if (readError) throw readError;
        const known = new Set((existing ?? []).map((row) => row.source_id).filter(Boolean));
        if (remindAt.getTime() <= Date.now() || cancelled) return;
        const rows = dueTomorrow.filter((task) => !known.has(task.id)).map((task) => ({
          owner_id: userId,
          title: `Tomorrow: ${task.title}`,
          description: task.nextAction || "Review this task before its due date.",
          remind_at: remindAt.toISOString(),
          channel: "in_app",
          status: "pending",
          source_type: "task",
          source_id: task.id,
          metadata: { due_date: task.dueDate, smart: true },
        }));
        if (rows.length && !cancelled) {
          const { error: insertError } = await supabase.from("reminders").insert(rows);
          if (insertError) throw insertError;
        }
        lastError.current = "";
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Smart reminders could not be scheduled.";
        if (!cancelled && lastError.current !== message) onError?.(message);
        lastError.current = message;
      } finally { running.current = false; }
    };
    void run();
    const interval = window.setInterval(() => { void run(); }, 60 * 1000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [onError, tasks, userId]);

  return null;
}
