# 🚀 DevPilot — Your Developer Command Centre

<p align="center">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=25&pause=1000&color=9FEF00&center=true&vCenter=true&width=800&lines=Plan+Smarter.+Build+Better.;Your+Projects.+Your+Workflow.+One+Workspace.;Stay+Focused.+Keep+Shipping." alt="DevPilot animated introduction" />
</p>

<p align="center">
  **A personal command centre for building, managing, and shipping software.**
  <br/>
  Bring projects, tasks, daily planning, focus sessions, project knowledge, and release tracking into one organised workspace.
</p>

<p align="center">
  <a href="https://devpilot.hempongroup.co.ke/">
    <img src="https://img.shields.io/badge/🌐_Open_DevPilot-Launch_App-9FEF00?style=for-the-badge&labelColor=111111" alt="Open DevPilot" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-Framework-000000?style=for-the-badge&logo=next.js" />
  <img src="https://img.shields.io/badge/TypeScript-Strict_Typing-3178C6?style=for-the-badge&logo=typescript" />
  <img src="https://img.shields.io/badge/Supabase-Cloud_Backend-3FCF8E?style=for-the-badge&logo=supabase" />
  <img src="https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Workspace-Personal-9FEF00?style=flat-square" />
  <img src="https://img.shields.io/badge/Platform-Web_%26_Mobile-blue?style=flat-square" />
  <img src="https://img.shields.io/badge/Theme-Dark_%26_Light-8A2BE2?style=flat-square" />
</p>

---

## ✨ Overview

**DevPilot** is a developer-focused productivity and project management application designed to make software development workflows easier to organise and manage.

Developers often work across multiple tools to manage projects, track tasks, record technical decisions, plan their days, monitor releases, and maintain focus.

DevPilot brings these activities together in one personal workspace.

From planning the next development session to documenting blockers and verifying a release, DevPilot provides a structured environment for keeping work organised and maintaining momentum.

**Live application:** [devpilot.hempongroup.co.ke](https://devpilot.hempongroup.co.ke/)

## 🌟 Core Features

### 📅 Daily Planning

Turn development goals into manageable daily work.

- Prioritise tasks and upcoming activities.
- Organise daily workloads.
- Plan realistic workdays.
- Maintain visibility over what needs attention.

### 📁 Projects & Tasks

Keep software development work structured.

- Organise development projects.
- Create and manage project tasks.
- Track progress and priorities.
- Capture ideas and actionable work items.

### ⚡ Focus Sessions

Make focused development time more intentional.

- Track focused work sessions.
- Maintain continuity between work periods.
- Record where you left off.
- Keep attention on meaningful development activities.

### 🧠 Project Memory

Keep important project context accessible.

- Record technical decisions.
- Document blockers and outstanding issues.
- Maintain project notes.
- Capture handover information.
- Preserve context between development sessions.

### 🚢 Release Tracking

Bring more structure to software delivery.

- Manage release targets.
- Organise release-related work.
- Maintain verification checklists.
- Track important release requirements.

### 🎨 Personalisation

Adapt the workspace to your preferred environment.

- Dark theme.
- Light theme.
- Consistent interface across the application.

### 📱 Progressive Web App

Use DevPilot beyond a conventional browser tab.

- Responsive desktop and mobile experience.
- Installable PWA.
- Application-shell offline fallback.
- App-like access on supported devices.

### ☁️ Cloud Workspace

Keep personal workspace data associated with the authenticated account.

- Supabase authentication.
- Account-scoped workspace synchronisation.
- Cloud-backed workspace storage.
- Authenticated access to personal workspaces.

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Application framework and routing |
| React | Component-driven interface |
| TypeScript | Type-safe development |
| Tailwind CSS | Responsive styling |
| Supabase | Authentication and cloud data infrastructure |
| PWA | Installable application experience |

## 🏗️ Application Architecture

DevPilot combines a modern Next.js frontend with Supabase-backed authentication and cloud workspace storage.

The architecture is designed around a personal workspace model, with authenticated users accessing their own workspace data.

### Architecture principles

- **Account-scoped data:** Workspace information is associated with the authenticated account.
- **Cloud-backed workspace:** Supabase provides the authentication and storage infrastructure.
- **Secure access:** Database access should enforce appropriate account-level permissions.
- **Responsive interface:** The application supports desktop and mobile layouts.
- **Installable experience:** PWA capabilities provide an app-like interface.
- **Maintainable development:** TypeScript and structured application code support ongoing development.

## 🚀 Getting Started

### Prerequisites

Ensure your development environment includes:

- Node.js 20.9 or newer.
- npm.
- Git.
- A Supabase project.

### 1. Clone the repository

```bash
git clone <repository-url>
cd <project-directory>
```

### 2. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env.local
```

Add your Supabase project credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_KEY
```

Use the appropriate Supabase publishable key or legacy anon key supported by the project's Supabase client configuration.

### 3. Install dependencies

```bash
npm install
```

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## 🔐 Supabase Configuration

Before using authenticated workspace functionality, configure your Supabase project.

### Database migrations

Apply the SQL migrations located in:

```text
supabase/
└── migrations/
```

Ensure the database schema matches the application's expected structure.

### Authentication configuration

Configure the required authentication URLs in your Supabase project, including the appropriate local development and production redirect destinations.

### Security requirements

DevPilot relies on account-scoped workspace access.

When configuring or extending the database:

- Enable and maintain appropriate Row Level Security (RLS) policies.
- Restrict workspace records to their authorised accounts.
- Validate authentication and data-access permissions.
- Keep privileged credentials on trusted server-side infrastructure.
- Never expose a Supabase service-role key in frontend code.
- Never commit production secrets or private credentials to version control.

## 📡 Data & Offline Support

DevPilot uses Supabase authentication and cloud storage to manage account-scoped workspace data.

An important architectural distinction:

**Workspace data is not stored in browser `localStorage`.**

The Progressive Web App provides an application-shell offline fallback, allowing the application shell to offer a more resilient experience when connectivity is unavailable.

However, the current implementation does not provide:

- Full offline workspace editing.
- Background workspace synchronisation.
- Guaranteed offline persistence of changes.

Cloud-backed workspace functionality requires the appropriate network connectivity.

This distinction is intentional and should remain clear when documenting future PWA improvements.

## 🧪 Development & Quality Assurance

Run the available project verification commands before submitting changes.

**Type checking**

```bash
npm run typecheck
```

**Linting**

```bash
npm run lint
```

**Production build**

```bash
npm run build
```

### Release readiness checklist

- [ ] TypeScript checks pass.
- [ ] ESLint checks pass.
- [ ] Production build completes successfully.
- [ ] Supabase authentication works.
- [ ] Workspace data remains account-scoped.
- [ ] Database access policies are correctly enforced.
- [ ] Project and task workflows function correctly.
- [ ] Focus sessions and daily planning behave correctly.
- [ ] Project notes and release tracking work correctly.
- [ ] Dark and light themes render correctly.
- [ ] Mobile and desktop layouts are responsive.
- [ ] PWA installation and application-shell fallback work.
- [ ] No privileged credentials are exposed.

## 🌍 Production

DevPilot is available as a web application:

<badge color="success">Live application</badge>

**[https://devpilot.hempongroup.co.ke/](https://devpilot.hempongroup.co.ke/)**

The production environment should maintain the required Supabase configuration, authentication redirect URLs, database migrations, and security policies.

## 🧭 Product Philosophy

DevPilot is built around a simple idea:

**Developers should spend more time building and less time trying to remember where they left off.**

The product focuses on five interconnected aspects of development productivity:

- 🗓️ **Plan:** Know what needs to be done.
- 📂 **Organise:** Keep projects and tasks structured.
- ⚡ **Focus:** Make meaningful progress.
- 🧠 **Remember:** Preserve technical context and decisions.
- 🚀 **Ship:** Track releases and verify delivery.

The goal is not to replace every development tool. It is to provide a reliable personal command centre that keeps the surrounding development workflow organised.

## 🤝 Built & Maintained by Hempon Group

DevPilot is developed and maintained by **[Hempon Group](https://hempongroup.co.ke/)**, a technology and digital products studio focused on building practical software solutions and modern digital experiences.

### Explore the project

- 🌐 **[Open DevPilot](https://devpilot.hempongroup.co.ke/)**
- 🏢 **[Hempon Group](https://hempongroup.co.ke/)**
- 💼 **[Hempon Portfolio](https://portfolio.hempongroup.co.ke/)**
- 📝 **[Building DevPilot — A Personal Productivity and Project Management App](https://portfolio.hempongroup.co.ke/posts/building-devpilot-personal-productivity-and-project-management-app)**

---

<p align="center">
  <strong>DEV PILOT</strong>
  <br/>
  <sub>Plan Smarter. Build Better. Ship With Confidence.</sub>
  <br/><br/>
  Built with ❤️ by <a href="https://hempongroup.co.ke/">Hempon Group</a>.
</p>

<p align="center">
  <sub>© Hempon Group. All rights reserved.</sub>
</p>
