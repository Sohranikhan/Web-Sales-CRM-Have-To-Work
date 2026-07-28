export const config = {
  app: {
    name: process.env.APP_NAME || 'PixelForge SDR',
    url: process.env.NEXTAUTH_URL || 'http://localhost:3000',
    env: process.env.NODE_ENV || 'development',
  },
  database: {
    url: process.env.DATABASE_URL!,
    poolMax: parseInt(process.env.PG_POOL_MAX || '10', 10),
  },
  auth: {
    secret: process.env.NEXTAUTH_SECRET || 'dev-secret-change-me',
    url: process.env.NEXTAUTH_URL || 'http://localhost:3000',
    sessionMaxAge: 30 * 24 * 60 * 60,
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: 'gpt-4o-mini',
    emailModel: 'gpt-4o-mini',
  },
  resend: {
    apiKey: process.env.RESEND_API_KEY || '',
    fromEmail: process.env.FROM_EMAIL || 'outreach@example.com',
    fromName: process.env.FROM_NAME || 'Alex from PixelForge',
  },
  hunter: {
    apiKey: process.env.HUNTER_API_KEY || '',
  },
  apollo: {
    apiKey: process.env.APOLLO_API_KEY || '',
  },
  google: {
    mapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
    customSearchApiKey: process.env.GOOGLE_CUSTOM_SEARCH_API_KEY || '',
    customSearchCx: process.env.GOOGLE_CUSTOM_SEARCH_CX || '',
    pageSpeedApiKey: process.env.GOOGLE_PAGESPEED_API_KEY || '',
  },
  builtwith: {
    apiKey: process.env.BUILTWITH_API_KEY || '',
  },
  firecrawl: {
    apiKey: process.env.FIRECRAWL_API_KEY || '',
  },
  slack: {
    webhookUrl: process.env.SLACK_WEBHOOK_URL || '',
  },
  worker: {
    pollIntervalMs: parseInt(process.env.WORKER_POLL_INTERVAL_MS || '5000', 10),
    maxConcurrentJobs: parseInt(process.env.WORKER_MAX_CONCURRENT || '3', 10),
    maxAttempts: parseInt(process.env.WORKER_MAX_ATTEMPTS || '3', 10),
  },
  scoring: {
    rules: [
      { reason: 'Old WordPress version', points: 20 },
      { reason: 'No SSL certificate', points: 10 },
      { reason: 'Broken layout detected', points: 25 },
      { reason: 'Slow website (LCP > 4s)', points: 15 },
      { reason: 'Hiring developers', points: 30 },
      { reason: 'No clear CTA', points: 15 },
      { reason: 'Poor mobile responsiveness', points: 10 },
      { reason: 'No contact form', points: 10 },
      { reason: 'Missing meta tags', points: 5 },
      { reason: 'Broken links found', points: 10 },
      { reason: 'No trust signals', points: 5 },
      { reason: 'Outdated copyright year', points: 5 },
    ],
    maxScore: 100,
  },
  campaigns: {
    defaultFollowupSequence: [
      { step: 1, type: 'initial', delayDays: 0 },
      { step: 2, type: 'followup_1', delayDays: 3 },
      { step: 3, type: 'followup_2', delayDays: 5 },
      { step: 4, type: 'followup_3', delayDays: 7 },
      { step: 5, type: 'followup_4', delayDays: 10 },
      { step: 6, type: 'breakup', delayDays: 14 },
    ],
    defaultSendingDays: [1, 2, 3, 4, 5],
    defaultSendingHoursStart: 9,
    defaultSendingHoursEnd: 17,
  },
} as const;
