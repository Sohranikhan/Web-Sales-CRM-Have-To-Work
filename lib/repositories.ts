import { db } from '@/lib/db';
import {
  companies,
  contacts,
  leads,
  campaigns,
  websiteAudits,
  emailHistory,
  replies,
  tasks,
  deals,
  notes,
  notifications,
  activityLogs,
  workerJobs,
  deadLetterQueue,
  metrics,
  settings,
  users,
} from '@/lib/db/schema';
import {
  eq,
  desc,
  asc,
  and,
  gte,
  lte,
  ilike,
  count,
  sql,
  inArray,
} from 'drizzle-orm';
import type {
  Company,
  NewCompany,
  Contact,
  NewContact,
  Lead,
  NewLead,
  Campaign,
  NewCampaign,
  WebsiteAudit,
  EmailRecord,
  Reply,
  Task,
  Deal,
  Note,
  Notification,
  ActivityLog,
  WorkerJob,
  Setting,
  User,
} from '@/lib/db/schema';

/* -------------------------------------------------------------------------- */
/*  Companies Repository                                                       */
/* -------------------------------------------------------------------------- */

export const companyRepo = {
  async findById(id: string): Promise<Company | undefined> {
    const [row] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, id))
      .limit(1);
    return row;
  },

  async findByWebsite(url: string): Promise<Company | undefined> {
    const [row] = await db
      .select()
      .from(companies)
      .where(eq(companies.website, url))
      .limit(1);
    return row;
  },

  async create(data: NewCompany): Promise<Company> {
    const [row] = await db.insert(companies).values(data).returning();
    return row;
  },

  async upsertByWebsite(data: NewCompany): Promise<Company> {
    const [row] = await db
      .insert(companies)
      .values(data)
      .onConflictDoUpdate({
        target: companies.website,
        set: {
          name: data.name,
          industry: data.industry,
          city: data.city,
          country: data.country,
          source: data.source,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  },

  async update(id: string, data: Partial<Company>): Promise<Company | undefined> {
    const [row] = await db
      .update(companies)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(companies.id, id))
      .returning();
    return row;
  },

  async list(opts: {
    page?: number;
    limit?: number;
    industry?: string;
    source?: string;
    search?: string;
    minScore?: number;
  } = {}): Promise<{ items: Company[]; total: number }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    if (opts.industry)
      conditions.push(eq(companies.industry, opts.industry));
    if (opts.source) conditions.push(eq(companies.source, opts.source as any));
    if (opts.search)
      conditions.push(ilike(companies.name, `%${opts.search}%`));
    if (opts.minScore !== undefined)
      conditions.push(gte(companies.websiteScore, opts.minScore));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select()
        .from(companies)
        .where(where)
        .orderBy(desc(companies.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: count() })
        .from(companies)
        .where(where),
    ]);

    return { items, total: totalRow.count };
  },

  async delete(id: string): Promise<void> {
    await db.delete(companies).where(eq(companies.id, id));
  },
};

/* -------------------------------------------------------------------------- */
/*  Contacts Repository                                                        */
/* -------------------------------------------------------------------------- */

export const contactRepo = {
  async findById(id: string): Promise<Contact | undefined> {
    const [row] = await db
      .select()
      .from(contacts)
      .where(eq(contacts.id, id))
      .limit(1);
    return row;
  },

  async findByEmail(email: string): Promise<Contact | undefined> {
    const [row] = await db
      .select()
      .from(contacts)
      .where(eq(contacts.email, email))
      .limit(1);
    return row;
  },

  async create(data: NewContact): Promise<Contact> {
    const [row] = await db.insert(contacts).values(data).returning();
    return row;
  },

  async update(
    id: string,
    data: Partial<Contact>
  ): Promise<Contact | undefined> {
    const [row] = await db
      .update(contacts)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(contacts.id, id))
      .returning();
    return row;
  },

  async listByCompany(companyId: string): Promise<Contact[]> {
    return db
      .select()
      .from(contacts)
      .where(eq(contacts.companyId, companyId))
      .orderBy(desc(contacts.isDecisionMaker), desc(contacts.confidenceScore));
  },

  async list(opts: {
    page?: number;
    limit?: number;
    search?: string;
    decisionMakersOnly?: boolean;
  } = {}): Promise<{ items: Contact[]; total: number }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    if (opts.search)
      conditions.push(
        sql`${contacts.fullName} ILIKE ${`%${opts.search}%`} OR ${contacts.email} ILIKE ${`%${opts.search}%`}`
      );
    if (opts.decisionMakersOnly)
      conditions.push(eq(contacts.isDecisionMaker, true));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select()
        .from(contacts)
        .where(where)
        .orderBy(desc(contacts.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(contacts).where(where),
    ]);

    return { items, total: totalRow.count };
  },

  async delete(id: string): Promise<void> {
    await db.delete(contacts).where(eq(contacts.id, id));
  },
};

/* -------------------------------------------------------------------------- */
/*  Leads Repository                                                           */
/* -------------------------------------------------------------------------- */

export const leadRepo = {
  async findById(id: string) {
    const [row] = await db
      .select({
        lead: leads,
        company: companies,
        contact: contacts,
        campaign: campaigns,
      })
      .from(leads)
      .leftJoin(companies, eq(leads.companyId, companies.id))
      .leftJoin(contacts, eq(leads.contactId, contacts.id))
      .leftJoin(campaigns, eq(leads.campaignId, campaigns.id))
      .where(eq(leads.id, id))
      .limit(1);
    return row;
  },

  async create(data: NewLead): Promise<Lead> {
    const [row] = await db.insert(leads).values(data).returning();
    return row;
  },

  async update(id: string, data: Partial<Lead>): Promise<Lead | undefined> {
    const [row] = await db
      .update(leads)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(leads.id, id))
      .returning();
    return row;
  },

  async list(opts: {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
    minScore?: number;
    campaignId?: string;
    assignedTo?: string;
  } = {}): Promise<{ items: any[]; total: number }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    if (opts.status) conditions.push(eq(leads.status, opts.status as any));
    if (opts.minScore !== undefined)
      conditions.push(gte(leads.leadScore, opts.minScore));
    if (opts.campaignId) conditions.push(eq(leads.campaignId, opts.campaignId));
    if (opts.assignedTo) conditions.push(eq(leads.assignedTo, opts.assignedTo));
    if (opts.search)
      conditions.push(
        sql`${companies.name} ILIKE ${`%${opts.search}%`} OR ${companies.website} ILIKE ${`%${opts.search}%`}`
      );

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select({
          lead: leads,
          company: companies,
          contact: contacts,
          campaign: campaigns,
        })
        .from(leads)
        .leftJoin(companies, eq(leads.companyId, companies.id))
        .leftJoin(contacts, eq(leads.contactId, contacts.id))
        .leftJoin(campaigns, eq(leads.campaignId, campaigns.id))
        .where(where)
        .orderBy(desc(leads.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: count() })
        .from(leads)
        .leftJoin(companies, eq(leads.companyId, companies.id))
        .where(where),
    ]);

    return { items, total: totalRow.count };
  },

  async findNeedsAudit(limit = 20) {
    return db
      .select({ lead: leads, company: companies })
      .from(leads)
      .innerJoin(companies, eq(leads.companyId, companies.id))
      .where(
        and(
          eq(leads.status, 'new'),
          sql`${companies.lastScanAt} IS NULL OR ${companies.lastScanAt} < NOW() - INTERVAL '7 days'`
        )
      )
      .limit(limit);
  },

  async findNeedsScoring(limit = 20) {
    return db
      .select({ lead: leads, company: companies })
      .from(leads)
      .innerJoin(companies, eq(leads.companyId, companies.id))
      .where(eq(leads.status, 'audited'))
      .limit(limit);
  },

  async findNeedsEnrichment(limit = 20) {
    return db
      .select({ lead: leads, company: companies })
      .from(leads)
      .innerJoin(companies, eq(leads.companyId, companies.id))
      .where(eq(leads.status, 'scored'))
      .limit(limit);
  },

  async findNeedsEmail(limit = 20) {
    return db
      .select({
        lead: leads,
        company: companies,
        contact: contacts,
        campaign: campaigns,
      })
      .from(leads)
      .innerJoin(companies, eq(leads.companyId, companies.id))
      .leftJoin(contacts, eq(leads.contactId, contacts.id))
      .leftJoin(campaigns, eq(leads.campaignId, campaigns.id))
      .where(
        and(
          eq(leads.status, 'enriched'),
          sql`${leads.contactId} IS NOT NULL`,
          sql`${contacts.email} IS NOT NULL`,
          sql`${contacts.verificationStatus} = 'valid'`
        )
      )
      .limit(limit);
  },

  async delete(id: string): Promise<void> {
    await db.delete(leads).where(eq(leads.id, id));
  },

  async findForFollowup(limit = 20) {
    return db
      .select({
        lead: leads,
        company: companies,
        contact: contacts,
        campaign: campaigns,
      })
      .from(leads)
      .innerJoin(companies, eq(leads.companyId, companies.id))
      .leftJoin(contacts, eq(leads.contactId, contacts.id))
      .leftJoin(campaigns, eq(leads.campaignId, campaigns.id))
      .where(
        and(
          inArray(leads.status, ['contacted', 'queued']),
          sql`${leads.lastContactedAt} IS NOT NULL`,
          sql`NOT EXISTS (
            SELECT 1 FROM replies WHERE replies.lead_id = leads.id
          )`,
          sql`NOT EXISTS (
            SELECT 1 FROM email_history eh
            WHERE eh.lead_id = leads.id AND eh.status = 'bounced'
          )`
        )
      )
      .limit(limit);
  },
};

/* -------------------------------------------------------------------------- */
/*  Campaigns Repository                                                       */
/* -------------------------------------------------------------------------- */

export const campaignRepo = {
  async findById(id: string): Promise<Campaign | undefined> {
    const [row] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, id))
      .limit(1);
    return row;
  },

  async create(data: NewCampaign): Promise<Campaign> {
    const [row] = await db.insert(campaigns).values(data).returning();
    return row;
  },

  async update(
    id: string,
    data: Partial<Campaign>
  ): Promise<Campaign | undefined> {
    const [row] = await db
      .update(campaigns)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(campaigns.id, id))
      .returning();
    return row;
  },

  async list(opts: { page?: number; limit?: number; status?: string } = {}): Promise<{
    items: Campaign[];
    total: number;
  }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const where = opts.status
      ? eq(campaigns.status, opts.status as any)
      : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select()
        .from(campaigns)
        .where(where)
        .orderBy(desc(campaigns.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(campaigns).where(where),
    ]);

    return { items, total: totalRow.count };
  },

  async listActive(): Promise<Campaign[]> {
    return db
      .select()
      .from(campaigns)
      .where(eq(campaigns.status, 'active'))
      .orderBy(desc(campaigns.createdAt));
  },

  async resetDailyCounters(): Promise<void> {
    await db
      .update(campaigns)
      .set({ emailsSentToday: 0, updatedAt: new Date() })
      .where(eq(campaigns.status, 'active'));
  },

  async delete(id: string): Promise<void> {
    await db.delete(campaigns).where(eq(campaigns.id, id));
  },
};

/* -------------------------------------------------------------------------- */
/*  Website Audits Repository                                                  */
/* -------------------------------------------------------------------------- */

export const auditRepo = {
  async findById(id: string): Promise<WebsiteAudit | undefined> {
    const [row] = await db
      .select()
      .from(websiteAudits)
      .where(eq(websiteAudits.id, id))
      .limit(1);
    return row;
  },

  async findByCompany(companyId: string): Promise<WebsiteAudit[]> {
    return db
      .select()
      .from(websiteAudits)
      .where(eq(websiteAudits.companyId, companyId))
      .orderBy(desc(websiteAudits.auditDate));
  },

  async create(data: typeof websiteAudits.$inferInsert): Promise<WebsiteAudit> {
    const [row] = await db.insert(websiteAudits).values(data).returning();
    return row;
  },
};

/* -------------------------------------------------------------------------- */
/*  Email History Repository                                                   */
/* -------------------------------------------------------------------------- */

export const emailRepo = {
  async findById(id: string): Promise<EmailRecord | undefined> {
    const [row] = await db
      .select()
      .from(emailHistory)
      .where(eq(emailHistory.id, id))
      .limit(1);
    return row;
  },

  async create(data: typeof emailHistory.$inferInsert): Promise<EmailRecord> {
    const [row] = await db.insert(emailHistory).values(data).returning();
    return row;
  },

  async update(
    id: string,
    data: Partial<EmailRecord>
  ): Promise<EmailRecord | undefined> {
    const [row] = await db
      .update(emailHistory)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(emailHistory.id, id))
      .returning();
    return row;
  },

  async findByLead(leadId: string): Promise<EmailRecord[]> {
    return db
      .select()
      .from(emailHistory)
      .where(eq(emailHistory.leadId, leadId))
      .orderBy(desc(emailHistory.createdAt));
  },

  async findByMessageId(messageId: string): Promise<EmailRecord | undefined> {
    const [row] = await db
      .select()
      .from(emailHistory)
      .where(eq(emailHistory.messageId, messageId))
      .limit(1);
    return row;
  },

  async findFailedForRetry(limit = 20): Promise<EmailRecord[]> {
    return db
      .select()
      .from(emailHistory)
      .where(
        and(
          inArray(emailHistory.status, ['failed', 'bounced']),
          sql`${emailHistory.retryCount} < 3`,
          sql`${emailHistory.nextRetryAt} IS NOT NULL AND ${emailHistory.nextRetryAt} <= NOW()`
        )
      )
      .limit(limit);
  },

  async list(opts: {
    page?: number;
    limit?: number;
    campaignId?: string;
    status?: string;
  } = {}): Promise<{ items: EmailRecord[]; total: number }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    if (opts.campaignId)
      conditions.push(eq(emailHistory.campaignId, opts.campaignId));
    if (opts.status) conditions.push(eq(emailHistory.status, opts.status as any));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select()
        .from(emailHistory)
        .where(where)
        .orderBy(desc(emailHistory.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(emailHistory).where(where),
    ]);

    return { items, total: totalRow.count };
  },
};

/* -------------------------------------------------------------------------- */
/*  Replies Repository                                                         */
/* -------------------------------------------------------------------------- */

export const replyRepo = {
  async findById(id: string): Promise<Reply | undefined> {
    const [row] = await db
      .select()
      .from(replies)
      .where(eq(replies.id, id))
      .limit(1);
    return row;
  },

  async create(data: typeof replies.$inferInsert): Promise<Reply> {
    const [row] = await db.insert(replies).values(data).returning();
    return row;
  },

  async update(id: string, data: Partial<Reply>): Promise<Reply | undefined> {
    const [row] = await db
      .update(replies)
      .set(data)
      .where(eq(replies.id, id))
      .returning();
    return row;
  },

  async findByLead(leadId: string): Promise<Reply[]> {
    return db
      .select()
      .from(replies)
      .where(eq(replies.leadId, leadId))
      .orderBy(desc(replies.receivedAt));
  },

  async listUnhandled(limit = 50): Promise<Reply[]> {
    return db
      .select()
      .from(replies)
      .where(eq(replies.isHandled, false))
      .orderBy(desc(replies.receivedAt))
      .limit(limit);
  },

  async list(opts: {
    page?: number;
    limit?: number;
    intent?: string;
    unhandledOnly?: boolean;
  } = {}): Promise<{ items: any[]; total: number }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    if (opts.intent) conditions.push(eq(replies.intent, opts.intent as any));
    if (opts.unhandledOnly) conditions.push(eq(replies.isHandled, false));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select({
          reply: replies,
          lead: leads,
          contact: contacts,
          company: companies,
        })
        .from(replies)
        .leftJoin(leads, eq(replies.leadId, leads.id))
        .leftJoin(contacts, eq(replies.contactId, contacts.id))
        .leftJoin(companies, eq(leads.companyId, companies.id))
        .where(where)
        .orderBy(desc(replies.receivedAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(replies).where(where),
    ]);

    return { items, total: totalRow.count };
  },
};

/* -------------------------------------------------------------------------- */
/*  Tasks Repository                                                           */
/* -------------------------------------------------------------------------- */

export const taskRepo = {
  async findById(id: string): Promise<Task | undefined> {
    const [row] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, id))
      .limit(1);
    return row;
  },

  async create(data: typeof tasks.$inferInsert): Promise<Task> {
    const [row] = await db.insert(tasks).values(data).returning();
    return row;
  },

  async update(id: string, data: Partial<Task>): Promise<Task | undefined> {
    const [row] = await db
      .update(tasks)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(tasks.id, id))
      .returning();
    return row;
  },

  async list(opts: {
    page?: number;
    limit?: number;
    status?: string;
    assignedTo?: string;
    leadId?: string;
  } = {}): Promise<{ items: Task[]; total: number }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    if (opts.status) conditions.push(eq(tasks.status, opts.status as any));
    if (opts.assignedTo) conditions.push(eq(tasks.assignedTo, opts.assignedTo));
    if (opts.leadId) conditions.push(eq(tasks.leadId, opts.leadId));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select()
        .from(tasks)
        .where(where)
        .orderBy(asc(tasks.dueDate), desc(tasks.priority))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(tasks).where(where),
    ]);

    return { items, total: totalRow.count };
  },
};

/* -------------------------------------------------------------------------- */
/*  Deals Repository                                                           */
/* -------------------------------------------------------------------------- */

export const dealRepo = {
  async findById(id: string): Promise<Deal | undefined> {
    const [row] = await db
      .select()
      .from(deals)
      .where(eq(deals.id, id))
      .limit(1);
    return row;
  },

  async create(data: typeof deals.$inferInsert): Promise<Deal> {
    const [row] = await db.insert(deals).values(data).returning();
    return row;
  },

  async update(id: string, data: Partial<Deal>): Promise<Deal | undefined> {
    const [row] = await db
      .update(deals)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(deals.id, id))
      .returning();
    return row;
  },

  async list(opts: { page?: number; limit?: number; stage?: string } = {}): Promise<{
    items: Deal[];
    total: number;
  }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const where = opts.stage ? eq(deals.stage, opts.stage as any) : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select()
        .from(deals)
        .where(where)
        .orderBy(desc(deals.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(deals).where(where),
    ]);

    return { items, total: totalRow.count };
  },
};

/* -------------------------------------------------------------------------- */
/*  Notes Repository                                                           */
/* -------------------------------------------------------------------------- */

export const noteRepo = {
  async create(data: typeof notes.$inferInsert): Promise<Note> {
    const [row] = await db.insert(notes).values(data).returning();
    return row;
  },

  async listByLead(leadId: string): Promise<Note[]> {
    return db
      .select()
      .from(notes)
      .where(eq(notes.leadId, leadId))
      .orderBy(desc(notes.createdAt));
  },

  async delete(id: string): Promise<void> {
    await db.delete(notes).where(eq(notes.id, id));
  },
};

/* -------------------------------------------------------------------------- */
/*  Notifications Repository                                                   */
/* -------------------------------------------------------------------------- */

export const notificationRepo = {
  async create(data: typeof notifications.$inferInsert): Promise<Notification> {
    const [row] = await db.insert(notifications).values(data).returning();
    return row;
  },

  async listByUser(
    userId: string,
    limit = 20
  ): Promise<{ items: Notification[]; unread: number }> {
    const [items, [unreadRow]] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt))
        .limit(limit),
      db
        .select({ count: count() })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.isRead, false)
          )
        ),
    ]);

    return { items, unread: unreadRow.count };
  },

  async markRead(id: string): Promise<void> {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id));
  },

  async markAllRead(userId: string): Promise<void> {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, userId));
  },
};

/* -------------------------------------------------------------------------- */
/*  Activity Log Repository                                                    */
/* -------------------------------------------------------------------------- */

export const activityRepo = {
  async create(data: typeof activityLogs.$inferInsert): Promise<ActivityLog> {
    const [row] = await db.insert(activityLogs).values(data).returning();
    return row;
  },

  async listRecent(limit = 20) {
    return db
      .select({
        log: activityLogs,
        userName: users.name,
        userAvatarUrl: users.avatarUrl,
      })
      .from(activityLogs)
      .leftJoin(users, eq(activityLogs.userId, users.id))
      .orderBy(desc(activityLogs.createdAt))
      .limit(limit);
  },

  async listByLead(leadId: string): Promise<ActivityLog[]> {
    return db
      .select()
      .from(activityLogs)
      .where(eq(activityLogs.leadId, leadId))
      .orderBy(desc(activityLogs.createdAt));
  },
};

/* -------------------------------------------------------------------------- */
/*  Worker Jobs Repository                                                     */
/* -------------------------------------------------------------------------- */

export const workerJobRepo = {
  async create(data: typeof workerJobs.$inferInsert): Promise<WorkerJob> {
    const [row] = await db.insert(workerJobs).values(data).returning();
    return row;
  },

  async update(id: string, data: Partial<WorkerJob>): Promise<WorkerJob | undefined> {
    const [row] = await db
      .update(workerJobs)
      .set(data)
      .where(eq(workerJobs.id, id))
      .returning();
    return row;
  },

  async list(opts: {
    page?: number;
    limit?: number;
    queue?: string;
    status?: string;
  } = {}): Promise<{ items: WorkerJob[]; total: number }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    if (opts.queue) conditions.push(eq(workerJobs.queueName, opts.queue));
    if (opts.status) conditions.push(eq(workerJobs.status, opts.status as any));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select()
        .from(workerJobs)
        .where(where)
        .orderBy(desc(workerJobs.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(workerJobs).where(where),
    ]);

    return { items, total: totalRow.count };
  },

  async stats() {
    const rows = await db
      .select({
        queueName: workerJobs.queueName,
        status: workerJobs.status,
        count: count(),
      })
      .from(workerJobs)
      .groupBy(workerJobs.queueName, workerJobs.status);
    return rows;
  },
};

/* -------------------------------------------------------------------------- */
/*  Dead Letter Queue Repository                                               */
/* -------------------------------------------------------------------------- */

export const dlqRepo = {
  async create(data: typeof deadLetterQueue.$inferInsert) {
    const [row] = await db.insert(deadLetterQueue).values(data).returning();
    return row;
  },

  async list(opts: { page?: number; limit?: number; queue?: string } = {}): Promise<{
    items: any[];
    total: number;
  }> {
    const page = opts.page || 1;
    const limit = Math.min(opts.limit || 50, 100);
    const offset = (page - 1) * limit;

    const where = opts.queue
      ? eq(deadLetterQueue.queueName, opts.queue)
      : undefined;

    const [items, [totalRow]] = await Promise.all([
      db
        .select()
        .from(deadLetterQueue)
        .where(where)
        .orderBy(desc(deadLetterQueue.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(deadLetterQueue).where(where),
    ]);

    return { items, total: totalRow.count };
  },

  async delete(id: string): Promise<void> {
    await db.delete(deadLetterQueue).where(eq(deadLetterQueue.id, id));
  },
};

/* -------------------------------------------------------------------------- */
/*  Metrics Repository                                                         */
/* -------------------------------------------------------------------------- */

export const metricRepo = {
  async upsert(date: Date, key: string, value: number, metadata?: any) {
    await db
      .insert(metrics)
      .values({
        date,
        metricKey: key,
        metricValue: String(value),
        metadata,
      })
      .onConflictDoUpdate({
        target: [metrics.date, metrics.metricKey],
        set: {
          metricValue: String(value),
          metadata,
          createdAt: new Date(),
        },
      });
  },

  async getRange(startDate: Date, endDate: Date, key?: string) {
    const conditions = [
      gte(metrics.date, startDate),
      lte(metrics.date, endDate),
    ];
    if (key) conditions.push(eq(metrics.metricKey, key));

    return db
      .select()
      .from(metrics)
      .where(and(...conditions))
      .orderBy(asc(metrics.date));
  },

  async getAllLatest() {
    const rows = await db.execute(sql`
      SELECT DISTINCT ON (metric_key) metric_key, metric_value, date, metadata
      FROM metrics
      ORDER BY metric_key, date DESC
    `);
    return rows.rows;
  },
};

/* -------------------------------------------------------------------------- */
/*  Settings Repository                                                        */
/* -------------------------------------------------------------------------- */

export const settingRepo = {
  async get(key: string): Promise<Setting | undefined> {
    const [row] = await db
      .select()
      .from(settings)
      .where(eq(settings.key, key))
      .limit(1);
    return row;
  },

  async getAll(): Promise<Setting[]> {
    return db.select().from(settings).orderBy(asc(settings.key));
  },

  async set(key: string, value: any, description?: string, userId?: string) {
    const [row] = await db
      .insert(settings)
      .values({
        key,
        value,
        description,
        updatedById: userId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: settings.key,
        set: {
          value,
          description,
          updatedById: userId,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  },
};

/* -------------------------------------------------------------------------- */
/*  Users Repository                                                           */
/* -------------------------------------------------------------------------- */

export type SafeUser = Omit<User, 'passwordHash' | 'updatedAt'>;

export const userRepo = {
  async findById(id: string): Promise<SafeUser | undefined> {
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        avatarUrl: users.avatarUrl,
        isActive: users.isActive,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return row;
  },

  async findByEmail(email: string): Promise<User | undefined> {
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    return row;
  },

  async create(data: typeof users.$inferInsert): Promise<User> {
    const [row] = await db.insert(users).values(data).returning();
    return row;
  },

  async updateLastLogin(id: string): Promise<void> {
    await db
      .update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, id));
  },

  async list(): Promise<SafeUser[]> {
    return db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        avatarUrl: users.avatarUrl,
        isActive: users.isActive,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
  },
};
