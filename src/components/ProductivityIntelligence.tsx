"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, FolderKanban, Sparkles, Target } from "lucide-react";
import type { AppData, Project, Task } from "@/lib/types";
import { supabase } from "@/lib/supabase";

type ActivityItem = {
  id: string;
  entity_type: string;
  entity_id: string | null;
  event_type: string;
  summary: string;
  metadata: Record<string, unknown> | null;
  occurred_at: string;
};

const dateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};
const readableDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function DailyBriefing({ data, onOpenTask, onOpenCalendar }: {
  data: AppData;
  onOpenTask: (taskId: string) => void;
  onOpenCalendar: (date: string) => void;
}) {
  const today = dateKey(new Date());
  const openTasks = data.tasks.filter((task) => !["done", "cancelled", "inbox"].includes(task.status));
  const overdue = openTasks.filter((task) => task.dueDate && task.dueDate < today);
  const dueToday = openTasks.filter((task) => task.dueDate === today);
  const blocked = openTasks.filter((task) => task.status === "blocked");
  const completedToday = data.tasks.filter((task) => task.status === "done" && task.completedAt?.slice(0, 10) === today);
  const focusMinutes = data.sessions.filter((session) => session.startedAt.slice(0, 10) === today && session.endedAt).reduce((sum, session) => sum + Math.max(0, Math.round((new Date(session.endedAt!).getTime() - new Date(session.startedAt).getTime()) / 60000)), 0);
  const priorityTask = [...dueToday, ...overdue, ...openTasks.filter((task) => task.priority === "urgent" || task.priority === "high")].find((task) => task.status !== "blocked") ?? openTasks.find((task) => task.status !== "blocked");
  return <section className="intelligence-brief panel">
    <div className="intelligence-section-heading"><div><span className="intelligence-eyebrow"><Sparkles size={13}/> DAILY BRIEFING</span><h2>Your day, at a glance</h2><p>A focused read of what needs attention and what is already moving.</p></div><span className="intelligence-date">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</span></div>
    <div className="briefing-metrics">
      <div><strong>{overdue.length}</strong><span>Overdue</span></div><div><strong>{dueToday.length}</strong><span>Due today</span></div><div><strong>{completedToday.length}</strong><span>Completed today</span></div><div><strong>{Math.floor(focusMinutes / 60)}h {focusMinutes % 60}m</strong><span>Focus logged</span></div>
    </div>
    <div className="briefing-focus-row">
      <div className="briefing-focus-copy"><span className="intelligence-eyebrow"><Target size={13}/> SUGGESTED NEXT MOVE</span>{priorityTask ? <><strong>{priorityTask.title}</strong><small>{priorityTask.dueDate ? `${priorityTask.dueDate < today ? "Overdue" : priorityTask.dueDate === today ? "Due today" : `Due ${readableDate(priorityTask.dueDate)}`} · ` : "No deadline · "}{priorityTask.priority} priority</small></> : <><strong>You have room to plan.</strong><small>No actionable tasks are currently waiting outside blocked work.</small></>}</div>
      {priorityTask ? <button className="btn btn-secondary" onClick={() => onOpenTask(priorityTask.id)}>Open task <ArrowUpRight size={14}/></button> : <button className="btn btn-secondary" onClick={() => onOpenCalendar(today)}>Review calendar <CalendarDays size={14}/></button>}
    </div>
    {(overdue.length > 0 || blocked.length > 0) && <div className="briefing-alerts">{overdue.length > 0 && <button onClick={() => onOpenCalendar(today)}><AlertTriangle size={14}/>{overdue.length} overdue item{overdue.length === 1 ? "" : "s"} need rescheduling</button>}{blocked.length > 0 && <span><Clock3 size={14}/>{blocked.length} blocked task{blocked.length === 1 ? "" : "s"} need an unblock action</span>}</div>}
  </section>;
}

function ProjectTimeline({ project, tasks, onOpenTask, onOpenProject }: { project: Project; tasks: Task[]; onOpenTask: (id: string) => void; onOpenProject: (id: string) => void }) {
  const projectTasks = tasks.filter((task) => (task.projectId === project.id || task.projectIds?.includes(project.id)) && task.status !== "cancelled");
  const completed = projectTasks.filter((task) => task.status === "done").length;
  const open = projectTasks.filter((task) => !["done", "cancelled"].includes(task.status));
  const nextTask = [...open].sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))[0];
  const dated = projectTasks.filter((task) => task.dueDate && task.status !== "cancelled").sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4);
  const percent = projectTasks.length ? Math.round(completed / projectTasks.length * 100) : 0;
  return <article className="project-timeline-card">
    <div className="project-timeline-top"><span className="project-dot big" style={{ background: project.color }}/><div><button className="project-timeline-project-button" onClick={() => onOpenProject(project.id)}><strong>{project.name}</strong></button><small>{project.status} · {completed}/{projectTasks.length} tasks complete</small></div><span className="project-progress-percent">{percent}%</span></div>
    <div className="project-progress-track"><i style={{ width: `${percent}%`, background: project.color }}/></div>
    <div className="project-timeline-next"><span>Next action</span><strong>{project.nextAction || nextTask?.title || "Add a clear next action"}</strong></div>
    {dated.length > 0 && <div className="project-milestone-list">{dated.map((task) => <button key={task.id} onClick={() => onOpenTask(task.id)}><span className={task.status === "done" ? "milestone-dot done" : "milestone-dot"}/><span>{task.title}</span><small>{readableDate(task.dueDate)}</small></button>)}</div>}
  </article>;
}

export default function ProductivityInsights({ userId, data, onOpenTask, onOpenProject }: {
  userId: string | null;
  data: AppData;
  onOpenTask: (taskId: string) => void;
  onOpenProject: (projectId: string) => void;
}) {
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  useEffect(() => {
    if (!userId || !supabase) { setActivity([]); return; }
    let alive = true;
    setActivityLoading(true);
    setActivityError("");
    supabase.from("workspace_activity").select("id,entity_type,entity_id,event_type,summary,metadata,occurred_at").eq("owner_id", userId).order("occurred_at", { ascending: false }).limit(40).then(({ data: rows, error }) => {
      if (!alive) return;
      if (error) setActivityError(error.message);
      else setActivity((rows ?? []) as ActivityItem[]);
      setActivityLoading(false);
    });
    return () => { alive = false; };
  }, [userId, data.tasks, data.projects, data.sessions]);

  const projectStats = useMemo(() => data.projects.filter((project) => project.status === "active").map((project) => ({ project, open: data.tasks.filter((task) => (task.projectId === project.id || task.projectIds?.includes(project.id)) && !["done", "cancelled"].includes(task.status)).length })).sort((a, b) => b.open - a.open), [data.projects, data.tasks]);
  const weekStart = useMemo(() => { const date = new Date(); date.setHours(0,0,0,0); date.setDate(date.getDate() - ((date.getDay() + 6) % 7)); return date; }, []);
  const weekKeys = useMemo(() => Array.from({ length: 7 }, (_, index) => { const date = new Date(weekStart); date.setDate(date.getDate() + index); return dateKey(date); }), [weekStart]);
  const weekCompleted = data.tasks.filter((task) => task.status === "done" && task.completedAt && weekKeys.includes(task.completedAt.slice(0, 10))).length;
  const weekCreated = data.tasks.filter((task) => weekKeys.includes(task.createdAt.slice(0, 10))).length;

  return <div className="productivity-intelligence">
    <section className="intelligence-overview-grid">
      <div className="intelligence-overview-card"><span><CheckCircle2 size={16}/> This week</span><strong>{weekCompleted}</strong><small>Tasks completed</small><div className="overview-footnote">{weekCreated} new task{weekCreated === 1 ? "" : "s"} captured this week</div></div>
      <div className="intelligence-overview-card"><span><FolderKanban size={16}/> Active projects</span><strong>{projectStats.length}</strong><small>Projects in motion</small><div className="overview-footnote">{projectStats.filter((item) => item.open === 0).length} with no open tasks</div></div>
      <div className="intelligence-overview-card"><span><Activity size={16}/> Focus sessions</span><strong>{data.sessions.length}</strong><small>Sessions recorded</small><div className="overview-footnote">{data.sessions.filter((session) => session.endedAt).length} completed sessions</div></div>
    </section>
    <section className="intelligence-panel panel">
      <div className="intelligence-section-heading"><div><span className="intelligence-eyebrow"><FolderKanban size={13}/> PROJECT FLOW</span><h2>Project timelines</h2><p>Progress, the next action and upcoming task milestones.</p></div></div>
      {projectStats.length ? <div className="project-timeline-grid">{projectStats.map(({ project }) => <ProjectTimeline key={project.id} project={project} tasks={data.tasks} onOpenTask={onOpenTask} onOpenProject={onOpenProject}/>)}</div> : <p className="intelligence-empty">Create an active project to see its timeline here.</p>}
    </section>
    <section className="intelligence-panel panel">
      <div className="intelligence-section-heading"><div><span className="intelligence-eyebrow"><Activity size={13}/> WORKSPACE HISTORY</span><h2>Recent activity</h2><p>A running record of meaningful changes in your workspace.</p></div><span className="activity-count">{activity.length} events</span></div>
      {activityLoading ? <p className="intelligence-empty">Loading activity…</p> : activityError ? <p className="intelligence-empty">Activity history is unavailable: {activityError}</p> : activity.length ? <div className="workspace-activity-list">{activity.map((item) => <div key={item.id}><span className="activity-marker"><Activity size={13}/></span><div><strong>{item.summary}</strong><small>{item.event_type.replaceAll("_", " ")} · {new Date(item.occurred_at).toLocaleString()}</small></div><button className="icon-button" aria-label="Open activity item" onClick={() => { if (item.entity_type === "task" && item.entity_id) onOpenTask(item.entity_id); if (item.entity_type === "project" && item.entity_id) onOpenProject(item.entity_id); }}><ArrowUpRight size={14}/></button></div>)}</div> : <p className="intelligence-empty">No activity has been recorded yet. New task, project and focus-session changes will appear here.</p>}
    </section>
  </div>;
}
