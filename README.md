# PixelForge SDR — AI Sales Development Platform

A production-ready AI SDR (Sales Development Representative) SaaS platform for website development agencies. Automatically finds businesses, audits their websites, discovers decision makers, generates personalized cold emails, and manages follow-up campaigns.

## Features

- **Lead Collection** — Automatically find businesses via Google Maps, Google Search, and Apollo
- **Website Audit Engine** — Audits tech stack, performance, SEO, accessibility, security, and more
- **Lead Scoring** — AI-powered scoring based on website issues (old WordPress, no SSL, slow, etc.)
- **Contact Discovery** — Finds and verifies decision maker emails via Hunter.io and Apollo
- **AI Personalization** — OpenAI-powered email generation that sounds human and references real issues
- **Campaign Manager** — Daily sending limits, business hours, random delays, email warmup
- **Follow-up Engine** — Automated AI-generated follow-up sequence (3→5→7→10 day intervals + breakup)
- **Reply Detection** — Webhook-based reply detection with AI analysis (intent, sentiment, urgency)
- **CRM** — Full lead, company, contact, deal, task, and activity management
- **Realtime Updates** — Socket.io-powered live notifications, activity feed, and worker status
- **Analytics** — Real-time dashboards with conversion funnels, campaign performance, and trends
- **Internal Automation** — PostgreSQL job queue + cron scheduler (no Redis required)

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, Recharts
- **Backend:** Next.js Route Handlers, Node.js
- **Database:** PostgreSQL with Drizzle ORM (also serves as the job queue backend)
- **Realtime:** Socket.io
- **AI:** OpenAI GPT-4o-mini
- **Email:** Resend API
- **Auth:** NextAuth.js with JWT sessions
- **Deployment:** Docker, PM2, VPS

## Architecture — No Redis Required

This platform uses a **PostgreSQL-native job queue** instead of Redis/BullMQ. The `worker_jobs` table with `FOR UPDATE SKIP LOCKED` provides atomic, concurrent-safe job claiming. This simplifies deployment to just PostgreSQL + the app.

```
┌──────────────────────────────────────────────────────────┐
│                 Next.js Custom Server (:3000)              │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────────┐  │
│  │  Pages   │  │ API Routes│  │  Socket.io Server      │  │
│  └──────────┘  └──────────┘  └────────────────────────┘  │
└──────────────────────┬───────────────────────────────────┘
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
    ┌──────────────────────┐ ┌──────────────┐
    │     PostgreSQL       │ │  Worker      │
    │  ┌────────────────┐  │ │  Process     │
    │  │  App Tables    │  │ │  (polls DB)  │
    │  │  worker_jobs   │  │ └──────────────┘
    │  │  (job queue)   │  │
    │  │  dead_letter_q │  │ ┌──────────────┐
    │  └────────────────┘  │ │  Scheduler   │
    └──────────────────────┘ │  (node-cron) │
                             └──────────────┘
```

### Three Process Types

1. **Web Server** (`npm run dev` / `npm start`) — Next.js + Socket.io
2. **Worker** (`npm run worker`) — Polls `worker_jobs` table and processes jobs
3. **Scheduler** (`npm run scheduler`) — Runs cron jobs that enqueue work

### Worker Queues (PostgreSQL Tables)

| Queue              | Purpose                           | Schedule              |
|--------------------|-----------------------------------|-----------------------|
| lead-collection    | Find new businesses               | 06:00 daily           |
| website-audit      | Audit company websites            | Every 30 min          |
| contact-finder     | Discover decision makers          | Every 30 min          |
| lead-scoring       | Score leads based on audit        | Every 30 min          |
| email-generation   | Generate AI-personalized emails   | On demand             |
| campaign-sender    | Send campaign emails              | Business hours (9-17) |
| followup           | Send follow-up sequence           | Hourly                |
| reply-processor    | Analyze incoming replies          | On webhook            |
| metrics            | Collect and store daily metrics   | Every 6 hours         |

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- API keys: OpenAI, Resend, Hunter.io (optional), Apollo (optional), Google APIs (optional)

### Installation

```bash
npm install
cp .env.example .env  # Fill in your API keys
npm run db:migrate
npm run db:seed
```

### Development

```bash
npm run dev        # Web server + Socket.io
npm run worker     # Background workers (separate terminal)
npm run scheduler  # Cron scheduler (separate terminal)
```

### Default Credentials

| Role           | Email                  | Password   |
|----------------|------------------------|------------|
| Super Admin    | admin@pixelforge.dev   | admin123   |
| Admin          | manager@pixelforge.dev | admin123   |
| Sales Manager  | sales@pixelforge.dev   | admin123   |

## Deployment

### Docker

```bash
docker-compose up -d
docker-compose exec app npm run db:migrate
docker-compose exec app npm run db:seed
```

### PM2 on VPS

```bash
npm install -g pm2
npm run build
npm run db:migrate && npm run db:seed
pm2 start ecosystem.config.js
pm2 save && pm2 startup
```

## Realtime Features

Socket.io powers live updates across the app:
- **Notifications** — Pushed instantly to the correct user's browser
- **Activity Feed** — AI worker actions appear in real-time on the dashboard
- **Worker Status** — Job start/complete/fail events update the workers page
- **Reply Alerts** — New replies trigger instant toast notifications

## License

MIT
