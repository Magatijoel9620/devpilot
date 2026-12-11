"use client";

import { useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleHelp,
  FolderKanban,
  Inbox,
  Lightbulb,
  ListTodo,
  Rocket,
  Settings,
  Sparkles,
  Target,
  X,
} from "lucide-react";

export type OnboardingDestination =
  | "today"
  | "inbox"
  | "projects"
  | "tasks"
  | "calendar"
  | "memory"
  | "insights"
  | "profile"
  | "settings";

type GuideStep = {
  eyebrow: string;
  title: string;
  description: string;
  destination: OnboardingDestination;
  destinationLabel: string;
  icon: typeof Target;
  points: string[];
  tip: string;
};

const steps: GuideStep[] = [
  {
    eyebrow: "01 · YOUR COMMAND CENTRE",
    title: "Start with Today",
    description:
      "Today is your daily command centre. It brings your priorities, available capacity and next actions into one focused view.",
    destination: "today",
    destinationLabel: "Open Today",
    icon: Target,
    points: [
      "Review your Daily Briefing before planning.",
      "Use Build my day to shape a realistic focus plan.",
      "Start a focus session from a task when you're ready to work.",
    ],
    tip: "Keep the plan achievable. A short list you can finish is more useful than a perfect backlog.",
  },
  {
    eyebrow: "02 · CAPTURE WITHOUT FRICTION",
    title: "Capture first. Organise next.",
    description:
      "Quick capture gives unfinished thoughts a safe place to land. Inbox is where you turn those thoughts into actionable work.",
    destination: "inbox",
    destinationLabel: "Open Inbox",
    icon: Inbox,
    points: [
      "Use Quick capture in the sidebar to record an idea or task.",
      "Keep new items in Inbox when you aren't ready to organise them.",
      "Review each item and give it a project, priority or due date.",
    ],
    tip: "Capture quickly; processing can happen later. Don't interrupt focused work just to organise an idea.",
  },
  {
    eyebrow: "03 · GIVE WORK A HOME",
    title: "Organise around projects",
    description:
      "Projects group related tasks, releases and notes so you can see the bigger picture and always know the next move.",
    destination: "projects",
    destinationLabel: "Open Projects",
    icon: FolderKanban,
    points: [
      "Create a project for each meaningful outcome or workstream.",
      "Use project status and next actions to keep momentum visible.",
      "Keep releases and project notes connected to the work they support.",
    ],
    tip: "A project should describe an outcome—not become another place to store an unfiltered task list.",
  },
  {
    eyebrow: "04 · KEEP WORK ACTIONABLE",
    title: "Your tasks, all in one view",
    description:
      "The Tasks workspace gives you a searchable view across projects, so you can review, filter and update work without losing the bigger picture.",
    destination: "tasks",
    destinationLabel: "Open All tasks",
    icon: ListTodo,
    points: [
      "Search and filter tasks across your workspace.",
      "Update status, priority, project and due dates from the task list.",
      "Open a task to review its details and keep the next action clear.",
    ],
    tip: "Use project filters to narrow your attention when the full workload feels noisy.",
  },
  {
    eyebrow: "05 · PLAN AROUND TIME",
    title: "Let Calendar show the shape of your week",
    description:
      "Calendar brings deadlines, standalone events and reminders into a time-based view, helping you see what's coming before it becomes urgent.",
    destination: "calendar",
    destinationLabel: "Open Calendar",
    icon: CalendarDays,
    points: [
      "Switch between Month, Week and Day views.",
      "Select a date to review the tasks and events scheduled for it.",
      "Add standalone events and reminders for appointments or milestones.",
    ],
    tip: "Dates are commitments. Add them when they help you make a decision, not just to fill every task field.",
  },
  {
    eyebrow: "06 · KEEP THE CONTEXT",
    title: "Build your project memory",
    description:
      "Project memory helps you return to work without reconstructing every decision. Insights helps you understand your workload patterns.",
    destination: "memory",
    destinationLabel: "Open Project memory",
    icon: BookOpen,
    points: [
      "Record decisions, blockers and useful technical context as notes.",
      "Keep notes attached to the project they belong to.",
      "Use Insights to review workload, focus and completion patterns.",
    ],
    tip: "Write notes for your future self: what changed, why it changed and what should happen next.",
  },
  {
    eyebrow: "07 · MAKE IT YOURS",
    title: "Set up your workspace",
    description:
      "Your profile and settings control how DevPilot identifies you and how your workspace behaves across sessions.",
    destination: "settings",
    destinationLabel: "Open Settings",
    icon: Settings,
    points: [
      "Add a display name and profile image under Profile.",
      "Choose your theme, timezone and planning defaults in Settings.",
      "Review security and account options whenever you need them.",
    ],
    tip: "You can reopen this guide any time from the account menu using Workspace guide.",
  },
];

export default function OnboardingGuide({
  open,
  stepIndex,
  onStepChange,
  onDismiss,
  onComplete,
  onExplore,
  userName,
}: {
  open: boolean;
  stepIndex: number;
  onStepChange: (index: number) => void;
  onDismiss: () => void;
  onComplete: () => void;
  onExplore: (destination: OnboardingDestination) => void;
  userName: string;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onDismiss);
  closeRef.current = onDismiss;
  const activeIndex = Math.min(Math.max(stepIndex, 0), steps.length - 1);
  const step = steps[activeIndex];
  const StepIcon = step.icon;
  const progress = ((activeIndex + 1) / steps.length) * 100;

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.querySelector<HTMLElement>(".onboarding-close")?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key === "ArrowRight" && activeIndex < steps.length - 1) {
        event.preventDefault();
        onStepChange(activeIndex + 1);
      }
      if (event.key === "ArrowLeft" && activeIndex > 0) {
        event.preventDefault();
        onStepChange(activeIndex - 1);
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, activeIndex, onStepChange]);

  if (!open) return null;

  return (
    <div
      className="onboarding-scrim"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <section
        ref={dialogRef}
        className="onboarding-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-description"
        tabIndex={-1}
      >
        <aside className="onboarding-rail">
          <div className="onboarding-brand">
            <span className="onboarding-brand-mark"><Sparkles size={17} /></span>
            <span>DEVPILOT <i>2.0</i></span>
          </div>
          <div className="onboarding-rail-copy">
            <span className="onboarding-kicker">YOUR WORKSPACE, IN SYNC</span>
            <h2>A clearer way to move work forward.</h2>
            <p>Take a quick tour of the tools that keep your projects, priorities and plans connected.</p>
          </div>
          <nav className="onboarding-steps" aria-label="Getting started steps">
            {steps.map((item, index) => {
              const Icon = item.icon;
              const isComplete = index < activeIndex;
              return (
                <button
                  key={item.eyebrow}
                  type="button"
                  className={`onboarding-step ${index === activeIndex ? "active" : ""} ${isComplete ? "complete" : ""}`}
                  onClick={() => onStepChange(index)}
                  aria-current={index === activeIndex ? "step" : undefined}
                >
                  <span className="onboarding-step-icon">
                    {isComplete ? <Check size={14} /> : <Icon size={14} />}
                  </span>
                  <span>{item.title}</span>
                  {index === activeIndex && <i />}
                </button>
              );
            })}
          </nav>
          <div className="onboarding-rail-foot">
            <span><CheckCircle2 size={14} /> Remembered on this device</span>
            <button type="button" onClick={onDismiss}>I&apos;ll explore later</button>
          </div>
        </aside>

        <div className="onboarding-main">
          <div className="onboarding-topline">
            <div>
              <span className="onboarding-kicker">LET&apos;S GET YOU SET UP</span>
              <p>Welcome, {userName.split("@")[0]}.</p>
            </div>
            <button className="onboarding-close" type="button" onClick={onDismiss} aria-label="Close workspace guide">
              <X size={18} />
            </button>
          </div>

          <div className="onboarding-progress" aria-label={`Step ${activeIndex + 1} of ${steps.length}`}>
            <span style={{ width: `${progress}%` }} />
          </div>

          <div className="onboarding-content" key={activeIndex}>
            <div className="onboarding-feature-icon"><StepIcon size={25} /></div>
            <span className="onboarding-kicker">{step.eyebrow}</span>
            <h1 id="onboarding-title">{step.title}</h1>
            <p className="onboarding-description" id="onboarding-description">{step.description}</p>
            <div className="onboarding-points">
              {step.points.map((point) => (
                <div className="onboarding-point" key={point}>
                  <span><Check size={13} /></span>
                  <p>{point}</p>
                </div>
              ))}
            </div>
            <div className="onboarding-tip">
              <Lightbulb size={17} />
              <p><strong>Quick tip</strong>{step.tip}</p>
            </div>
          </div>

          <div className="onboarding-footer">
            <div className="onboarding-step-count">STEP <strong>{String(activeIndex + 1).padStart(2, "0")}</strong> / {String(steps.length).padStart(2, "0")}</div>
            <div className="onboarding-actions">
              {activeIndex > 0 && (
                <button className="btn btn-secondary onboarding-back" type="button" onClick={() => onStepChange(activeIndex - 1)}>
                  <ArrowLeft size={15} /> Back
                </button>
              )}
              {activeIndex < steps.length - 1 ? (
                <>
                  <button className="btn btn-secondary onboarding-explore" type="button" onClick={() => onExplore(step.destination)}>
                    {step.destinationLabel} <Rocket size={14} />
                  </button>
                  <button className="btn btn-primary" type="button" onClick={() => onStepChange(activeIndex + 1)}>
                    Next step <ArrowRight size={15} />
                  </button>
                </>
              ) : (
                <>
                  <button className="btn btn-secondary onboarding-explore" type="button" onClick={() => onExplore(step.destination)}>
                    {step.destinationLabel} <Settings size={14} />
                  </button>
                  <button className="btn btn-primary" type="button" onClick={onComplete}>
                    Finish guide <CheckCircle2 size={15} />
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="onboarding-mobile-help"><CircleHelp size={13} /> You can reopen this guide from your account menu.</div>
        </div>
      </section>
    </div>
  );
}
