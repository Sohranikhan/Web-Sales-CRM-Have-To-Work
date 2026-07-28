import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  numeric,
  pgSchema,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

/* -------------------------------------------------------------------------- */
/*  Enums                                                                      */
/* -------------------------------------------------------------------------- */

export const userRoleEnum = pgEnum('user_role', [
  'super_admin',
  'admin',
  'sales_manager',
]);

export const leadStatusEnum = pgEnum('lead_status', [
  'new',
  'audited',
  'scored',
  'enriched',
  'queued',
  'contacted',
  'replied',
  'interested',
  'meeting_booked',
  'not_interested',
  'bounced',
  'unsubscribed',
]);

export const companySourceEnum = pgEnum('company_source', [
  'google_maps',
  'google_search',
  'apollo',
  'manual',
  'import',
  'referral',
]);

export const contactVerificationEnum = pgEnum('contact_verification', [
  'unverified',
  'valid',
  'invalid',
  'catch_all',
  'unknown',
]);

export const campaignStatusEnum = pgEnum('campaign_status', [
  'draft',
  'active',
  'paused',
  'completed',
  'archived',
]);

export const emailStatusEnum = pgEnum('email_status', [
  'pending',
  'queued',
  'sending',
  'sent',
  'delivered',
  'opened',
  'clicked',
  'bounced',
  'failed',
  'replied',
]);

export const emailTypeEnum = pgEnum('email_type', [
  'initial',
  'followup_1',
  'followup_2',
  'followup_3',
  'followup_4',
  'breakup',
]);

export const replyIntentEnum = pgEnum('reply_intent', [
  'interested',
  'meeting',
  'need_later',
  'not_interested',
  'wrong_contact',
  'out_of_office',
  'auto_reply',
]);

export const taskStatusEnum = pgEnum('task_status', [
  'pending',
  'in_progress',
  'completed',
  'cancelled',
]);

export const taskPriorityEnum = pgEnum('task_priority', [
  'low',
  'medium',
  'high',
  'urgent',
]);

export const dealStageEnum = pgEnum('deal_stage', [
  'new',
  'qualified',
  'proposal',
  'negotiation',
  'won',
  'lost',
]);

export const notificationTypeEnum = pgEnum('notification_type', [
  'reply',
  'bounce',
  'meeting',
  'task',
  'campaign',
  'worker',
  'system',
]);

export const workerStatusEnum = pgEnum('worker_status', [
  'idle',
  'running',
  'error',
  'stopped',
]);

export const jobStatusEnum = pgEnum('job_status', [
  'waiting',
  'active',
  'completed',
  'failed',
  'delayed',
  'dead',
]);

/* -------------------------------------------------------------------------- */
/*  Users                                                                      */
/* -------------------------------------------------------------------------- */

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  role: userRoleEnum('role').default('sales_manager').notNull(),
  avatarUrl: text('avatar_url'),
  isActive: boolean('is_active').default(true).notNull(),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/* -------------------------------------------------------------------------- */
/*  Companies                                                                  */
/* -------------------------------------------------------------------------- */

export const companies = pgTable(
  'companies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    website: varchar('website', { length: 500 }).notNull(),
    industry: varchar('industry', { length: 255 }),
    description: text('description'),
    city: varchar('city', { length: 255 }),
    country: varchar('country', { length: 255 }),
    phone: varchar('phone', { length: 50 }),
    employeeCount: varchar('employee_count', { length: 50 }),
    revenueRange: varchar('revenue_range', { length: 50 }),
    source: companySourceEnum('source').default('manual').notNull(),
    technologies: jsonb('technologies').$type<string[]>(),
    websiteScore: integer('website_score'),
    lastScanAt: timestamp('last_scan_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    websiteIdx: uniqueIndex('companies_website_idx').on(table.website),
    industryIdx: index('companies_industry_idx').on(table.industry),
    sourceIdx: index('companies_source_idx').on(table.source),
    scoreIdx: index('companies_score_idx').on(table.websiteScore),
  })
);

/* -------------------------------------------------------------------------- */
/*  Contacts                                                                   */
/* -------------------------------------------------------------------------- */

export const contacts = pgTable(
  'contacts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    fullName: varchar('full_name', { length: 255 }).notNull(),
    firstName: varchar('first_name', { length: 100 }),
    lastName: varchar('last_name', { length: 100 }),
    jobTitle: varchar('job_title', { length: 255 }),
    email: varchar('email', { length: 255 }),
    linkedin: varchar('linkedin', { length: 500 }),
    phone: varchar('phone', { length: 50 }),
    verificationStatus: contactVerificationEnum('verification_status')
      .default('unverified')
      .notNull(),
    confidenceScore: integer('confidence_score').default(0).notNull(),
    isDecisionMaker: boolean('is_decision_maker').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    companyIdx: index('contacts_company_idx').on(table.companyId),
    emailIdx: uniqueIndex('contacts_email_idx').on(table.email),
    decisionMakerIdx: index('contacts_dm_idx').on(table.isDecisionMaker),
  })
);

/* -------------------------------------------------------------------------- */
/*  Leads                                                                      */
/* -------------------------------------------------------------------------- */

export const leads = pgTable(
  'leads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id').references(() => contacts.id, {
      onDelete: 'set null',
    }),
    status: leadStatusEnum('status').default('new').notNull(),
    leadScore: integer('lead_score').default(0).notNull(),
    scoreReasons: jsonb('score_reasons').$type<ScoreReason[]>(),
    assignedTo: uuid('assigned_to').references(() => users.id, {
      onDelete: 'set null',
    }),
    campaignId: uuid('campaign_id').references(() => campaigns.id, {
      onDelete: 'set null',
    }),
    lastContactedAt: timestamp('last_contacted_at'),
    repliedAt: timestamp('replied_at'),
    meetingBookedAt: timestamp('meeting_booked_at'),
    notes: text('notes'),
    tags: jsonb('tags').$type<string[]>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    companyIdx: index('leads_company_idx').on(table.companyId),
    contactIdx: index('leads_contact_idx').on(table.contactId),
    statusIdx: index('leads_status_idx').on(table.status),
    scoreIdx: index('leads_score_idx').on(table.leadScore),
    assignedIdx: index('leads_assigned_idx').on(table.assignedTo),
    campaignIdx: index('leads_campaign_idx').on(table.campaignId),
    createdIdx: index('leads_created_idx').on(table.createdAt),
  })
);

/* -------------------------------------------------------------------------- */
/*  Campaigns                                                                  */
/* -------------------------------------------------------------------------- */

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    status: campaignStatusEnum('status').default('draft').notNull(),
    targetIndustries: jsonb('target_industries').$type<string[]>(),
    minLeadScore: integer('min_lead_score').default(0).notNull(),
    maxDailyEmails: integer('max_daily_emails').default(50).notNull(),
    emailsSentToday: integer('emails_sent_today').default(0).notNull(),
    followupSequence: jsonb('followup_sequence').$type<FollowupStep[]>(),
    sendingHoursStart: integer('sending_hours_start').default(9).notNull(),
    sendingHoursEnd: integer('sending_hours_end').default(17).notNull(),
    sendingDays: jsonb('sending_days').$type<number[]>(),
    sendingTimezone: varchar('sending_timezone', { length: 50 }).default('UTC'),
    fromName: varchar('from_name', { length: 255 }),
    fromEmail: varchar('from_email', { length: 255 }),
    replyTo: varchar('reply_to', { length: 255 }),
    warmupEnabled: boolean('warmup_enabled').default(false).notNull(),
    randomDelayMin: integer('random_delay_min').default(30).notNull(),
    randomDelayMax: integer('random_delay_max').default(180).notNull(),
    startDate: timestamp('start_date'),
    endDate: timestamp('end_date'),
    createdById: uuid('created_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index('campaigns_status_idx').on(table.status),
    createdByIdx: index('campaigns_created_by_idx').on(table.createdById),
  })
);

/* -------------------------------------------------------------------------- */
/*  Website Audits                                                             */
/* -------------------------------------------------------------------------- */

export const websiteAudits = pgTable(
  'website_audits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    auditDate: timestamp('audit_date').defaultNow().notNull(),
    techStack: jsonb('tech_stack').$type<string[]>(),
    cms: varchar('cms', { length: 100 }),
    hosting: varchar('hosting', { length: 100 }),
    framework: varchar('framework', { length: 100 }),
    hasSsl: boolean('has_ssl'),
    sslExpiry: timestamp('ssl_expiry'),
    coreWebVitals: jsonb('core_web_vitals').$type<CoreWebVitals>(),
    performanceScore: integer('performance_score'),
    accessibilityScore: integer('accessibility_score'),
    bestPracticesScore: integer('best_practices_score'),
    seoScore: integer('seo_score'),
    brokenLinks: jsonb('broken_links').$type<BrokenLink[]>(),
    imageIssues: jsonb('image_issues').$type<ImageIssue[]>(),
    hasForms: boolean('has_forms'),
    hasCta: boolean('has_cta'),
    securityHeaders: jsonb('security_headers').$type<SecurityHeader[]>(),
    trustSignals: jsonb('trust_signals').$type<string[]>(),
    aiSummary: text('ai_summary'),
    overallScore: integer('overall_score'),
    issues: jsonb('issues').$type<AuditIssue[]>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    companyIdx: index('audits_company_idx').on(table.companyId),
    dateIdx: index('audits_date_idx').on(table.auditDate),
  })
);

/* -------------------------------------------------------------------------- */
/*  Email History                                                              */
/* -------------------------------------------------------------------------- */

export const emailHistory = pgTable(
  'email_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id').references(() => contacts.id, {
      onDelete: 'set null',
    }),
    campaignId: uuid('campaign_id').references(() => campaigns.id, {
      onDelete: 'set null',
    }),
    type: emailTypeEnum('type').default('initial').notNull(),
    status: emailStatusEnum('status').default('pending').notNull(),
    subject: varchar('subject', { length: 500 }).notNull(),
    body: text('body').notNull(),
    fromEmail: varchar('from_email', { length: 255 }).notNull(),
    toEmail: varchar('to_email', { length: 255 }).notNull(),
    messageId: varchar('message_id', { length: 500 }),
    opensCount: integer('opens_count').default(0).notNull(),
    clicksCount: integer('clicks_count').default(0).notNull(),
    sentAt: timestamp('sent_at'),
    deliveredAt: timestamp('delivered_at'),
    openedAt: timestamp('opened_at'),
    bouncedAt: timestamp('bounced_at'),
    bounceReason: text('bounce_reason'),
    retryCount: integer('retry_count').default(0).notNull(),
    nextRetryAt: timestamp('next_retry_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    leadIdx: index('emails_lead_idx').on(table.leadId),
    campaignIdx: index('emails_campaign_idx').on(table.campaignId),
    statusIdx: index('emails_status_idx').on(table.status),
    typeIdx: index('emails_type_idx').on(table.type),
    sentAtIdx: index('emails_sent_at_idx').on(table.sentAt),
  })
);

/* -------------------------------------------------------------------------- */
/*  Replies                                                                    */
/* -------------------------------------------------------------------------- */

export const replies = pgTable(
  'replies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id').references(() => contacts.id, {
      onDelete: 'set null',
    }),
    emailId: uuid('email_id').references(() => emailHistory.id, {
      onDelete: 'set null',
    }),
    subject: varchar('subject', { length: 500 }),
    body: text('body').notNull(),
    fromEmail: varchar('from_email', { length: 255 }).notNull(),
    receivedAt: timestamp('received_at').defaultNow().notNull(),
    intent: replyIntentEnum('intent'),
    sentiment: varchar('sentiment', { length: 20 }),
    urgency: varchar('urgency', { length: 20 }),
    hasMeetingRequest: boolean('has_meeting_request').default(false).notNull(),
    budget: varchar('budget', { length: 100 }),
    timeline: varchar('timeline', { length: 100 }),
    isDecisionMaker: boolean('is_decision_maker'),
    aiAnalysis: jsonb('ai_analysis'),
    suggestedResponse: text('suggested_response'),
    isHandled: boolean('is_handled').default(false).notNull(),
    handledById: uuid('handled_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    handledAt: timestamp('handled_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    leadIdx: index('replies_lead_idx').on(table.leadId),
    emailIdx: index('replies_email_idx').on(table.emailId),
    intentIdx: index('replies_intent_idx').on(table.intent),
    handledIdx: index('replies_handled_idx').on(table.isHandled),
    receivedAtIdx: index('replies_received_at_idx').on(table.receivedAt),
  })
);

/* -------------------------------------------------------------------------- */
/*  Tasks                                                                      */
/* -------------------------------------------------------------------------- */

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'cascade' }),
    dealId: uuid('deal_id').references(() => deals.id, {
      onDelete: 'cascade',
    }),
    assignedTo: uuid('assigned_to').references(() => users.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 500 }).notNull(),
    description: text('description'),
    status: taskStatusEnum('status').default('pending').notNull(),
    priority: taskPriorityEnum('priority').default('medium').notNull(),
    dueDate: timestamp('due_date'),
    completedAt: timestamp('completed_at'),
    createdById: uuid('created_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    leadIdx: index('tasks_lead_idx').on(table.leadId),
    dealIdx: index('tasks_deal_idx').on(table.dealId),
    assignedIdx: index('tasks_assigned_idx').on(table.assignedTo),
    statusIdx: index('tasks_status_idx').on(table.status),
    dueDateIdx: index('tasks_due_date_idx').on(table.dueDate),
  })
);

/* -------------------------------------------------------------------------- */
/*  Deals                                                                      */
/* -------------------------------------------------------------------------- */

export const deals = pgTable(
  'deals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id').references(() => contacts.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 255 }).notNull(),
    value: numeric('value', { precision: 12, scale: 2 }),
    stage: dealStageEnum('stage').default('new').notNull(),
    probability: integer('probability').default(0).notNull(),
    expectedCloseDate: timestamp('expected_close_date'),
    assignedTo: uuid('assigned_to').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdById: uuid('created_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    leadIdx: index('deals_lead_idx').on(table.leadId),
    stageIdx: index('deals_stage_idx').on(table.stage),
    assignedIdx: index('deals_assigned_idx').on(table.assignedTo),
  })
);

/* -------------------------------------------------------------------------- */
/*  Activity Log                                                               */
/* -------------------------------------------------------------------------- */

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 50 }).notNull(),
    description: text('description').notNull(),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('activity_user_idx').on(table.userId),
    leadIdx: index('activity_lead_idx').on(table.leadId),
    typeIdx: index('activity_type_idx').on(table.type),
    createdIdx: index('activity_created_idx').on(table.createdAt),
  })
);

/* -------------------------------------------------------------------------- */
/*  Notes                                                                      */
/* -------------------------------------------------------------------------- */

export const notes = pgTable(
  'notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    leadIdx: index('notes_lead_idx').on(table.leadId),
    userIdx: index('notes_user_idx').on(table.userId),
  })
);

/* -------------------------------------------------------------------------- */
/*  Notifications                                                              */
/* -------------------------------------------------------------------------- */

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    message: text('message').notNull(),
    link: text('link'),
    isRead: boolean('is_read').default(false).notNull(),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('notifications_user_idx').on(table.userId),
    readIdx: index('notifications_read_idx').on(table.isRead),
    createdIdx: index('notifications_created_idx').on(table.createdAt),
  })
);

/* -------------------------------------------------------------------------- */
/*  Worker Jobs (tracking)                                                     */
/* -------------------------------------------------------------------------- */

export const workerJobs = pgTable(
  'worker_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    queueName: varchar('queue_name', { length: 100 }).notNull(),
    jobName: varchar('job_name', { length: 255 }).notNull(),
    status: jobStatusEnum('status').default('waiting').notNull(),
    payload: jsonb('payload'),
    result: jsonb('result'),
    error: text('error'),
    progress: integer('progress').default(0).notNull(),
    attempts: integer('attempts').default(0).notNull(),
    maxAttempts: integer('max_attempts').default(3).notNull(),
    priority: integer('priority').default(0).notNull(),
    scheduledAt: timestamp('scheduled_at').defaultNow().notNull(),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    failedAt: timestamp('failed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    queueIdx: index('worker_jobs_queue_idx').on(table.queueName),
    statusIdx: index('worker_jobs_status_idx').on(table.status),
    scheduledIdx: index('worker_jobs_scheduled_idx').on(table.scheduledAt),
  })
);

/* -------------------------------------------------------------------------- */
/*  Dead Letter Queue                                                          */
/* -------------------------------------------------------------------------- */

export const deadLetterQueue = pgTable(
  'dead_letter_queue',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    originalJobId: uuid('original_job_id'),
    queueName: varchar('queue_name', { length: 100 }).notNull(),
    jobName: varchar('job_name', { length: 255 }).notNull(),
    payload: jsonb('payload'),
    error: text('error').notNull(),
    errorStack: text('error_stack'),
    attempts: integer('attempts').notNull(),
    lastErrorAt: timestamp('last_error_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    queueIdx: index('dlq_queue_idx').on(table.queueName),
    createdIdx: index('dlq_created_idx').on(table.createdAt),
  })
);

/* -------------------------------------------------------------------------- */
/*  Metrics (daily rollup)                                                     */
/* -------------------------------------------------------------------------- */

export const metrics = pgTable(
  'metrics',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    date: timestamp('date').notNull(),
    metricKey: varchar('metric_key', { length: 100 }).notNull(),
    metricValue: numeric('metric_value', { precision: 14, scale: 4 }),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    dateKeyIdx: uniqueIndex('metrics_date_key_idx').on(
      table.date,
      table.metricKey
    ),
    dateIdx: index('metrics_date_idx').on(table.date),
  })
);

/* -------------------------------------------------------------------------- */
/*  Settings (key-value app settings)                                          */
/* -------------------------------------------------------------------------- */

export const settings = pgTable('settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  key: varchar('key', { length: 100 }).notNull().unique(),
  value: jsonb('value'),
  description: text('description'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedById: uuid('updated_by_id').references(() => users.id, {
    onDelete: 'set null',
  }),
});

/* -------------------------------------------------------------------------- */
/*  Relations                                                                  */
/* -------------------------------------------------------------------------- */

export const companiesRelations = relations(companies, ({ many }) => ({
  contacts: many(contacts),
  leads: many(leads),
  audits: many(websiteAudits),
}));

export const contactsRelations = relations(contacts, ({ one, many }) => ({
  company: one(companies, {
    fields: [contacts.companyId],
    references: [companies.id],
  }),
  leads: many(leads),
}));

export const leadsRelations = relations(leads, ({ one, many }) => ({
  company: one(companies, {
    fields: [leads.companyId],
    references: [companies.id],
  }),
  contact: one(contacts, {
    fields: [leads.contactId],
    references: [contacts.id],
  }),
  campaign: one(campaigns, {
    fields: [leads.campaignId],
    references: [campaigns.id],
  }),
  assignedTo: one(users, {
    fields: [leads.assignedTo],
    references: [users.id],
  }),
  emails: many(emailHistory),
  replies: many(replies),
  tasks: many(tasks),
  notes: many(notes),
  activityLogs: many(activityLogs),
}));

export const campaignsRelations = relations(campaigns, ({ one, many }) => ({
  leads: many(leads),
  emails: many(emailHistory),
  createdBy: one(users, {
    fields: [campaigns.createdById],
    references: [users.id],
  }),
}));

export const emailHistoryRelations = relations(emailHistory, ({ one }) => ({
  lead: one(leads, {
    fields: [emailHistory.leadId],
    references: [leads.id],
  }),
  contact: one(contacts, {
    fields: [emailHistory.contactId],
    references: [contacts.id],
  }),
  campaign: one(campaigns, {
    fields: [emailHistory.campaignId],
    references: [campaigns.id],
  }),
  reply: one(replies, { fields: [emailHistory.id], references: [replies.emailId] }),
}));

export const repliesRelations = relations(replies, ({ one }) => ({
  lead: one(leads, {
    fields: [replies.leadId],
    references: [leads.id],
  }),
  contact: one(contacts, {
    fields: [replies.contactId],
    references: [contacts.id],
  }),
  email: one(emailHistory, {
    fields: [replies.emailId],
    references: [emailHistory.id],
  }),
  handledBy: one(users, {
    fields: [replies.handledById],
    references: [users.id],
  }),
}));

export const tasksRelations = relations(tasks, ({ one }) => ({
  lead: one(leads, { fields: [tasks.leadId], references: [leads.id] }),
  deal: one(deals, { fields: [tasks.dealId], references: [deals.id] }),
  assignedTo: one(users, {
    fields: [tasks.assignedTo],
    references: [users.id],
  }),
  createdBy: one(users, {
    fields: [tasks.createdById],
    references: [users.id],
  }),
}));

export const dealsRelations = relations(deals, ({ one, many }) => ({
  lead: one(leads, { fields: [deals.leadId], references: [leads.id] }),
  contact: one(contacts, {
    fields: [deals.contactId],
    references: [contacts.id],
  }),
  assignedTo: one(users, {
    fields: [deals.assignedTo],
    references: [users.id],
  }),
  tasks: many(tasks),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  user: one(users, {
    fields: [activityLogs.userId],
    references: [users.id],
  }),
  lead: one(leads, {
    fields: [activityLogs.leadId],
    references: [leads.id],
  }),
}));

export const notesRelations = relations(notes, ({ one }) => ({
  lead: one(leads, { fields: [notes.leadId], references: [leads.id] }),
  user: one(users, { fields: [notes.userId], references: [users.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

export const websiteAuditsRelations = relations(websiteAudits, ({ one }) => ({
  company: one(companies, {
    fields: [websiteAudits.companyId],
    references: [companies.id],
  }),
}));

export const usersRelations = relations(users, ({ many }) => ({
  leads: many(leads),
  notifications: many(notifications),
  tasks: many(tasks),
  deals: many(deals),
}));

/* -------------------------------------------------------------------------- */
/*  Type definitions for JSONB columns                                         */
/* -------------------------------------------------------------------------- */

export interface ScoreReason {
  reason: string;
  points: number;
}

export interface FollowupStep {
  step: number;
  type: string;
  delayDays: number;
  promptOverride?: string;
}

export interface CoreWebVitals {
  lcp?: number;
  fid?: number;
  cls?: number;
  fcp?: number;
  inp?: number;
  ttfb?: number;
}

export interface BrokenLink {
  url: string;
  statusCode: number;
  context: string;
}

export interface ImageIssue {
  src: string;
  issue: string;
  altMissing: boolean;
}

export interface SecurityHeader {
  header: string;
  status: 'present' | 'missing' | 'weak';
  value?: string;
}

export interface AuditIssue {
  category: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
}

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Company = typeof companies.$inferSelect;
export type NewCompany = typeof companies.$inferInsert;
export type Contact = typeof contacts.$inferSelect;
export type NewContact = typeof contacts.$inferInsert;
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type Campaign = typeof campaigns.$inferSelect;
export type NewCampaign = typeof campaigns.$inferInsert;
export type WebsiteAudit = typeof websiteAudits.$inferSelect;
export type EmailRecord = typeof emailHistory.$inferSelect;
export type Reply = typeof replies.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Deal = typeof deals.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type WorkerJob = typeof workerJobs.$inferSelect;
export type ActivityLog = typeof activityLogs.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Setting = typeof settings.$inferSelect;
