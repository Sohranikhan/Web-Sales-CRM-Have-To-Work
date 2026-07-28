import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import * as schema from '../lib/db/schema';
import bcrypt from 'bcryptjs';

async function migrate() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
  });
  const db = drizzle(pool, { schema });

  console.log('Running migrations...');

  await db.execute(sql`
    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
  `);

  await db.execute(sql`
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
  `);

  /* ---------------- Enums ---------------- */
  const enumDefs = [
    `DO $$ BEGIN CREATE TYPE user_role AS ENUM ('super_admin', 'admin', 'sales_manager'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE lead_status AS ENUM ('new','audited','scored','enriched','queued','contacted','replied','interested','meeting_booked','not_interested','bounced','unsubscribed'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE company_source AS ENUM ('google_maps','google_search','apollo','manual','import','referral'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE contact_verification AS ENUM ('unverified','valid','invalid','catch_all','unknown'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE campaign_status AS ENUM ('draft','active','paused','completed','archived'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE email_status AS ENUM ('pending','queued','sending','sent','delivered','opened','clicked','bounced','failed','replied'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE email_type AS ENUM ('initial','followup_1','followup_2','followup_3','followup_4','breakup'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE reply_intent AS ENUM ('interested','meeting','need_later','not_interested','wrong_contact','out_of_office','auto_reply'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE task_status AS ENUM ('pending','in_progress','completed','cancelled'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE task_priority AS ENUM ('low','medium','high','urgent'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE deal_stage AS ENUM ('new','qualified','proposal','negotiation','won','lost'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE notification_type AS ENUM ('reply','bounce','meeting','task','campaign','worker','system'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE worker_status AS ENUM ('idle','running','error','stopped'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE job_status AS ENUM ('waiting','active','completed','failed','delayed','dead'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  ];

  for (const def of enumDefs) {
    await db.execute(sql.raw(def));
  }

  /* ---------------- Tables ---------------- */
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "users" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "email" varchar(255) NOT NULL UNIQUE,
      "password_hash" varchar(255) NOT NULL,
      "name" varchar(255) NOT NULL,
      "role" user_role DEFAULT 'sales_manager' NOT NULL,
      "avatar_url" text,
      "is_active" boolean DEFAULT true NOT NULL,
      "last_login_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "companies" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "name" varchar(255) NOT NULL,
      "website" varchar(500) NOT NULL,
      "industry" varchar(255),
      "description" text,
      "city" varchar(255),
      "country" varchar(255),
      "phone" varchar(50),
      "employee_count" varchar(50),
      "revenue_range" varchar(50),
      "source" company_source DEFAULT 'manual' NOT NULL,
      "technologies" jsonb,
      "website_score" integer,
      "last_scan_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "companies_website_idx" ON "companies"("website");
    CREATE INDEX IF NOT EXISTS "companies_industry_idx" ON "companies"("industry");
    CREATE INDEX IF NOT EXISTS "companies_source_idx" ON "companies"("source");
    CREATE INDEX IF NOT EXISTS "companies_score_idx" ON "companies"("website_score");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "contacts" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
      "full_name" varchar(255) NOT NULL,
      "first_name" varchar(100),
      "last_name" varchar(100),
      "job_title" varchar(255),
      "email" varchar(255),
      "linkedin" varchar(500),
      "phone" varchar(50),
      "verification_status" contact_verification DEFAULT 'unverified' NOT NULL,
      "confidence_score" integer DEFAULT 0 NOT NULL,
      "is_decision_maker" boolean DEFAULT false NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "contacts_company_idx" ON "contacts"("company_id");
    CREATE UNIQUE INDEX IF NOT EXISTS "contacts_email_idx" ON "contacts"("email");
    CREATE INDEX IF NOT EXISTS "contacts_dm_idx" ON "contacts"("is_decision_maker");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "campaigns" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "name" varchar(255) NOT NULL,
      "description" text,
      "status" campaign_status DEFAULT 'draft' NOT NULL,
      "target_industries" jsonb,
      "min_lead_score" integer DEFAULT 0 NOT NULL,
      "max_daily_emails" integer DEFAULT 50 NOT NULL,
      "emails_sent_today" integer DEFAULT 0 NOT NULL,
      "followup_sequence" jsonb,
      "sending_hours_start" integer DEFAULT 9 NOT NULL,
      "sending_hours_end" integer DEFAULT 17 NOT NULL,
      "sending_days" jsonb,
      "sending_timezone" varchar(50) DEFAULT 'UTC',
      "from_name" varchar(255),
      "from_email" varchar(255),
      "reply_to" varchar(255),
      "warmup_enabled" boolean DEFAULT false NOT NULL,
      "random_delay_min" integer DEFAULT 30 NOT NULL,
      "random_delay_max" integer DEFAULT 180 NOT NULL,
      "start_date" timestamp,
      "end_date" timestamp,
      "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "campaigns_status_idx" ON "campaigns"("status");
    CREATE INDEX IF NOT EXISTS "campaigns_created_by_idx" ON "campaigns"("created_by_id");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "leads" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
      "contact_id" uuid REFERENCES "contacts"("id") ON DELETE SET NULL,
      "status" lead_status DEFAULT 'new' NOT NULL,
      "lead_score" integer DEFAULT 0 NOT NULL,
      "score_reasons" jsonb,
      "assigned_to" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "campaign_id" uuid REFERENCES "campaigns"("id") ON DELETE SET NULL,
      "last_contacted_at" timestamp,
      "replied_at" timestamp,
      "meeting_booked_at" timestamp,
      "notes" text,
      "tags" jsonb,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "leads_company_idx" ON "leads"("company_id");
    CREATE INDEX IF NOT EXISTS "leads_contact_idx" ON "leads"("contact_id");
    CREATE INDEX IF NOT EXISTS "leads_status_idx" ON "leads"("status");
    CREATE INDEX IF NOT EXISTS "leads_score_idx" ON "leads"("lead_score");
    CREATE INDEX IF NOT EXISTS "leads_assigned_idx" ON "leads"("assigned_to");
    CREATE INDEX IF NOT EXISTS "leads_campaign_idx" ON "leads"("campaign_id");
    CREATE INDEX IF NOT EXISTS "leads_created_idx" ON "leads"("created_at");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "website_audits" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
      "audit_date" timestamp DEFAULT now() NOT NULL,
      "tech_stack" jsonb,
      "cms" varchar(100),
      "hosting" varchar(100),
      "framework" varchar(100),
      "has_ssl" boolean,
      "ssl_expiry" timestamp,
      "core_web_vitals" jsonb,
      "performance_score" integer,
      "accessibility_score" integer,
      "best_practices_score" integer,
      "seo_score" integer,
      "broken_links" jsonb,
      "image_issues" jsonb,
      "has_forms" boolean,
      "has_cta" boolean,
      "security_headers" jsonb,
      "trust_signals" jsonb,
      "ai_summary" text,
      "overall_score" integer,
      "issues" jsonb,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "audits_company_idx" ON "website_audits"("company_id");
    CREATE INDEX IF NOT EXISTS "audits_date_idx" ON "website_audits"("audit_date");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "email_history" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "lead_id" uuid NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE,
      "contact_id" uuid REFERENCES "contacts"("id") ON DELETE SET NULL,
      "campaign_id" uuid REFERENCES "campaigns"("id") ON DELETE SET NULL,
      "type" email_type DEFAULT 'initial' NOT NULL,
      "status" email_status DEFAULT 'pending' NOT NULL,
      "subject" varchar(500) NOT NULL,
      "body" text NOT NULL,
      "from_email" varchar(255) NOT NULL,
      "to_email" varchar(255) NOT NULL,
      "message_id" varchar(500),
      "opens_count" integer DEFAULT 0 NOT NULL,
      "clicks_count" integer DEFAULT 0 NOT NULL,
      "sent_at" timestamp,
      "delivered_at" timestamp,
      "opened_at" timestamp,
      "bounced_at" timestamp,
      "bounce_reason" text,
      "retry_count" integer DEFAULT 0 NOT NULL,
      "next_retry_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "emails_lead_idx" ON "email_history"("lead_id");
    CREATE INDEX IF NOT EXISTS "emails_campaign_idx" ON "email_history"("campaign_id");
    CREATE INDEX IF NOT EXISTS "emails_status_idx" ON "email_history"("status");
    CREATE INDEX IF NOT EXISTS "emails_type_idx" ON "email_history"("type");
    CREATE INDEX IF NOT EXISTS "emails_sent_at_idx" ON "email_history"("sent_at");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "replies" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "lead_id" uuid NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE,
      "contact_id" uuid REFERENCES "contacts"("id") ON DELETE SET NULL,
      "email_id" uuid REFERENCES "email_history"("id") ON DELETE SET NULL,
      "subject" varchar(500),
      "body" text NOT NULL,
      "from_email" varchar(255) NOT NULL,
      "received_at" timestamp DEFAULT now() NOT NULL,
      "intent" reply_intent,
      "sentiment" varchar(20),
      "urgency" varchar(20),
      "has_meeting_request" boolean DEFAULT false NOT NULL,
      "budget" varchar(100),
      "timeline" varchar(100),
      "is_decision_maker" boolean,
      "ai_analysis" jsonb,
      "suggested_response" text,
      "is_handled" boolean DEFAULT false NOT NULL,
      "handled_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "handled_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "replies_lead_idx" ON "replies"("lead_id");
    CREATE INDEX IF NOT EXISTS "replies_email_idx" ON "replies"("email_id");
    CREATE INDEX IF NOT EXISTS "replies_intent_idx" ON "replies"("intent");
    CREATE INDEX IF NOT EXISTS "replies_handled_idx" ON "replies"("is_handled");
    CREATE INDEX IF NOT EXISTS "replies_received_at_idx" ON "replies"("received_at");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "deals" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "lead_id" uuid NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE,
      "contact_id" uuid REFERENCES "contacts"("id") ON DELETE SET NULL,
      "title" varchar(255) NOT NULL,
      "value" numeric(12,2),
      "stage" deal_stage DEFAULT 'new' NOT NULL,
      "probability" integer DEFAULT 0 NOT NULL,
      "expected_close_date" timestamp,
      "assigned_to" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "deals_lead_idx" ON "deals"("lead_id");
    CREATE INDEX IF NOT EXISTS "deals_stage_idx" ON "deals"("stage");
    CREATE INDEX IF NOT EXISTS "deals_assigned_idx" ON "deals"("assigned_to");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "tasks" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "lead_id" uuid REFERENCES "leads"("id") ON DELETE CASCADE,
      "deal_id" uuid REFERENCES "deals"("id") ON DELETE CASCADE,
      "assigned_to" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "title" varchar(500) NOT NULL,
      "description" text,
      "status" task_status DEFAULT 'pending' NOT NULL,
      "priority" task_priority DEFAULT 'medium' NOT NULL,
      "due_date" timestamp,
      "completed_at" timestamp,
      "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "tasks_lead_idx" ON "tasks"("lead_id");
    CREATE INDEX IF NOT EXISTS "tasks_deal_idx" ON "tasks"("deal_id");
    CREATE INDEX IF NOT EXISTS "tasks_assigned_idx" ON "tasks"("assigned_to");
    CREATE INDEX IF NOT EXISTS "tasks_status_idx" ON "tasks"("status");
    CREATE INDEX IF NOT EXISTS "tasks_due_date_idx" ON "tasks"("due_date");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "activity_logs" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "lead_id" uuid REFERENCES "leads"("id") ON DELETE CASCADE,
      "type" varchar(50) NOT NULL,
      "description" text NOT NULL,
      "metadata" jsonb,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "activity_user_idx" ON "activity_logs"("user_id");
    CREATE INDEX IF NOT EXISTS "activity_lead_idx" ON "activity_logs"("lead_id");
    CREATE INDEX IF NOT EXISTS "activity_type_idx" ON "activity_logs"("type");
    CREATE INDEX IF NOT EXISTS "activity_created_idx" ON "activity_logs"("created_at");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "notes" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "lead_id" uuid NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE,
      "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "content" text NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "notes_lead_idx" ON "notes"("lead_id");
    CREATE INDEX IF NOT EXISTS "notes_user_idx" ON "notes"("user_id");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "notifications" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "type" notification_type NOT NULL,
      "title" varchar(255) NOT NULL,
      "message" text NOT NULL,
      "link" text,
      "is_read" boolean DEFAULT false NOT NULL,
      "metadata" jsonb,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "notifications_user_idx" ON "notifications"("user_id");
    CREATE INDEX IF NOT EXISTS "notifications_read_idx" ON "notifications"("is_read");
    CREATE INDEX IF NOT EXISTS "notifications_created_idx" ON "notifications"("created_at");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "worker_jobs" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "queue_name" varchar(100) NOT NULL,
      "job_name" varchar(255) NOT NULL,
      "status" job_status DEFAULT 'waiting' NOT NULL,
      "payload" jsonb,
      "result" jsonb,
      "error" text,
      "progress" integer DEFAULT 0 NOT NULL,
      "attempts" integer DEFAULT 0 NOT NULL,
      "max_attempts" integer DEFAULT 3 NOT NULL,
      "priority" integer DEFAULT 0 NOT NULL,
      "scheduled_at" timestamp DEFAULT now() NOT NULL,
      "started_at" timestamp,
      "completed_at" timestamp,
      "failed_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "worker_jobs_queue_idx" ON "worker_jobs"("queue_name");
    CREATE INDEX IF NOT EXISTS "worker_jobs_status_idx" ON "worker_jobs"("status");
    CREATE INDEX IF NOT EXISTS "worker_jobs_scheduled_idx" ON "worker_jobs"("scheduled_at");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "dead_letter_queue" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "original_job_id" uuid,
      "queue_name" varchar(100) NOT NULL,
      "job_name" varchar(255) NOT NULL,
      "payload" jsonb,
      "error" text NOT NULL,
      "error_stack" text,
      "attempts" integer NOT NULL,
      "last_error_at" timestamp NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "dlq_queue_idx" ON "dead_letter_queue"("queue_name");
    CREATE INDEX IF NOT EXISTS "dlq_created_idx" ON "dead_letter_queue"("created_at");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "metrics" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "date" timestamp NOT NULL,
      "metric_key" varchar(100) NOT NULL,
      "metric_value" numeric(14,4),
      "metadata" jsonb,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "metrics_date_key_idx" ON "metrics"("date","metric_key");
    CREATE INDEX IF NOT EXISTS "metrics_date_idx" ON "metrics"("date");
  `));

  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS "settings" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "key" varchar(100) NOT NULL UNIQUE,
      "value" jsonb,
      "description" text,
      "updated_at" timestamp DEFAULT now() NOT NULL,
      "updated_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL
    );
  `));

  console.log('Migrations complete.');
  await pool.end();
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
