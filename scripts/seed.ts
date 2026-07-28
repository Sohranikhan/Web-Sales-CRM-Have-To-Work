import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { eq } from 'drizzle-orm';
import * as schema from '../lib/db/schema';
import bcrypt from 'bcryptjs';

async function seed() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  const db = drizzle(pool, { schema });

  console.log('Seeding database...');

  // Create default users
  const passwordHash = await bcrypt.hash('admin123', 10);

  const existingAdmin = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, 'admin@pixelforge.dev'))
    .limit(1);

  if (existingAdmin.length === 0) {
    await db.insert(schema.users).values([
      {
        email: 'admin@pixelforge.dev',
        passwordHash,
        name: 'Alex Chen',
        role: 'super_admin',
      },
      {
        email: 'manager@pixelforge.dev',
        passwordHash,
        name: 'Sarah Johnson',
        role: 'admin',
      },
      {
        email: 'sales@pixelforge.dev',
        passwordHash,
        name: 'Mike Rodriguez',
        role: 'sales_manager',
      },
    ]);
    console.log('Created default users');
  }

  // Create default settings
  const existingSettings = await db
    .select()
    .from(schema.settings)
    .limit(1);

  if (existingSettings.length === 0) {
    await db.insert(schema.settings).values([
      {
        key: 'lead_collection_enabled',
        value: true,
        description: 'Enable automatic lead collection',
      },
      {
        key: 'lead_collection_keywords',
        value: [
          'dental clinic',
          'restaurant',
          'law firm',
          'real estate agency',
          'plumber',
          'electrician',
          'roofing company',
          'accounting firm',
          'fitness studio',
          'auto repair',
        ],
        description: 'Keywords for Google Maps lead collection',
      },
      {
        key: 'lead_collection_locations',
        value: [
          'New York, NY',
          'Los Angeles, CA',
          'Chicago, IL',
          'Houston, TX',
          'Miami, FL',
        ],
        description: 'Locations for lead collection',
      },
      {
        key: 'email_warmup_days',
        value: 14,
        description: 'Number of days for email warmup',
      },
      {
        key: 'max_concurrent_workers',
        value: 5,
        description: 'Maximum concurrent worker processes',
      },
      {
        key: 'bounce_rate_threshold',
        value: 5,
        description: 'Bounce rate percentage threshold to pause campaigns',
      },
    ]);
    console.log('Created default settings');
  }

  console.log('Seed complete.');
  console.log('');
  console.log('Default credentials:');
  console.log('  Super Admin: admin@pixelforge.dev / admin123');
  console.log('  Admin:       manager@pixelforge.dev / admin123');
  console.log('  Sales:       sales@pixelforge.dev / admin123');
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
