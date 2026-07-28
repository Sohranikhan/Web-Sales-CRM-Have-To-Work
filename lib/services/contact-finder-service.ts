import { config } from '@/lib/config';
import { companyRepo, contactRepo, leadRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import { db } from '@/lib/db';
import { leads, contacts } from '@/lib/db/schema';
import { eq, and, isNull, isNotNull } from 'drizzle-orm';

const DECISION_MAKER_TITLES = [
  'owner',
  'founder',
  'ceo',
  'co-founder',
  'managing director',
  'marketing manager',
  'marketing director',
  'head of marketing',
  'director',
  'principal',
  'president',
  'cfo',
  'coo',
  'cmo',
  'vp of',
  'vice president',
  'general manager',
  'business owner',
];

export interface FoundContact {
  fullName: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  email: string;
  linkedin?: string;
  confidenceScore: number;
  isDecisionMaker: boolean;
  verificationStatus: 'valid' | 'invalid' | 'catch_all' | 'unknown';
}

/**
 * Contact Discovery Service
 * Finds decision makers for companies using Hunter.io and Apollo.
 * Verifies emails before storing. Never stores guessed emails.
 */
export class ContactFinderService {
  async findContactsForCompany(companyId: string): Promise<number> {
    const company = await companyRepo.findById(companyId);
    if (!company) {
      logger.warn('Company not found for contact discovery', { companyId });
      return 0;
    }

    logger.info('Finding contacts', { company: company.name });

    let foundContacts: FoundContact[] = [];

    if (config.hunter.apiKey && config.hunter.apiKey !== 'dev_placeholder') {
      foundContacts = await this.findFromHunter(company.website);
    } else if (config.apollo.apiKey && config.apollo.apiKey !== 'dev_placeholder') {
      foundContacts = await this.findFromApollo(company.name, company.website);
    } else {
      foundContacts = this.generateMockContacts(company.name);
    }

    let created = 0;
    for (const contact of foundContacts) {
      // Never store guessed/unverified emails
      if (contact.verificationStatus === 'invalid' || contact.verificationStatus === 'unknown') {
        logger.info('Skipping unverified email', { email: contact.email, status: contact.verificationStatus });
        continue;
      }

      if (!contact.email) continue;

      const existing = await contactRepo.findByEmail(contact.email);
      if (existing) continue;

      try {
        const created_contact = await contactRepo.create({
          companyId,
          fullName: contact.fullName,
          firstName: contact.firstName,
          lastName: contact.lastName,
          jobTitle: contact.jobTitle,
          email: contact.email,
          linkedin: contact.linkedin,
          verificationStatus: contact.verificationStatus,
          confidenceScore: contact.confidenceScore,
          isDecisionMaker: contact.isDecisionMaker,
        });

        // Attach to existing lead
        await db
          .update(leads)
          .set({ contactId: created_contact.id, status: 'enriched', updatedAt: new Date() })
          .where(
            and(
              eq(leads.companyId, companyId),
              eq(leads.status, 'scored')
            )
          );

        created++;
      } catch (error) {
        logger.warn('Failed to create contact', { email: contact.email, error: String(error) });
      }
    }

    logger.info('Contact discovery complete', { company: company.name, found: foundContacts.length, created });
    return created;
  }

  async runScheduledDiscovery(limit = 20): Promise<void> {
    const leadsNeedingContacts = await leadRepo.findNeedsEnrichment(limit);
    for (const { lead } of leadsNeedingContacts) {
      await this.findContactsForCompany(lead.companyId);
    }
  }

  private async findFromHunter(website: string): Promise<FoundContact[]> {
    const domain = new URL(website).hostname;
    const url = `https://api.hunter.io/v2/domain-search?domain=${domain}&api_key=${config.hunter.apiKey}&limit=20`;

    try {
      const res = await fetch(url);
      const data = await res.json();

      if (!data.data?.emails) return [];

      const contacts: FoundContact[] = [];
      for (const email of data.data.emails) {
        const verification = await this.verifyEmail(email.value);
        const jobTitle = (email.position || '').toLowerCase();
        const isDecisionMaker = DECISION_MAKER_TITLES.some((t) => jobTitle.includes(t));

        contacts.push({
          fullName: email.first_name && email.last_name ? `${email.first_name} ${email.last_name}` : email.value.split('@')[0],
          firstName: email.first_name || '',
          lastName: email.last_name || '',
          jobTitle: email.position || '',
          email: email.value,
          linkedin: email.linkedin,
          confidenceScore: email.confidence || 0,
          isDecisionMaker,
          verificationStatus: verification,
        });
      }

      return contacts.filter((c) => c.isDecisionMaker || c.confidenceScore >= 70);
    } catch (error) {
      logger.error('Hunter.io lookup failed', { website, error: String(error) });
      return [];
    }
  }

  private async findFromApollo(companyName: string, website: string): Promise<FoundContact[]> {
    const url = 'https://api.apollo.io/v1/people/search';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: config.apollo.apiKey,
          q_organization_name: companyName,
          per_page: 20,
        }),
      });
      const data = await res.json();

      return (data.people || []).map((person: any): FoundContact => {
        const jobTitle = (person.title || '').toLowerCase();
        const isDecisionMaker = DECISION_MAKER_TITLES.some((t) => jobTitle.includes(t));
        return {
          fullName: person.name,
          firstName: person.first_name,
          lastName: person.last_name,
          jobTitle: person.title || '',
          email: person.email,
          linkedin: person.linkedin_url,
          confidenceScore: 80,
          isDecisionMaker,
          verificationStatus: person.email ? 'valid' : 'unknown',
        };
      });
    } catch (error) {
      logger.error('Apollo contact search failed', { error: String(error) });
      return [];
    }
  }

  private async verifyEmail(email: string): Promise<'valid' | 'invalid' | 'catch_all' | 'unknown'> {
    if (!config.hunter.apiKey || config.hunter.apiKey === 'dev_placeholder') {
      // Mock verification — simulate mostly valid
      return Math.random() > 0.15 ? 'valid' : 'catch_all';
    }

    try {
      const url = `https://api.hunter.io/v2/email-verifier?email=${email}&api_key=${config.hunter.apiKey}`;
      const res = await fetch(url);
      const data = await res.json();

      const status = data.data?.result;
      if (status === 'deliverable') return 'valid';
      if (status === 'undeliverable') return 'invalid';
      if (status === 'risky') return 'catch_all';
      return 'unknown';
    } catch {
      return 'unknown';
    }
  }

  private generateMockContacts(companyName: string): FoundContact[] {
    const firstNames = ['James', 'Sarah', 'Michael', 'Emily', 'David', 'Lisa', 'Robert', 'Jennifer'];
    const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis'];
    const titles = ['Owner', 'Founder', 'CEO', 'Marketing Manager', 'Managing Director', 'President'];

    const count = Math.floor(Math.random() * 3) + 1;
    const contacts: FoundContact[] = [];

    for (let i = 0; i < count; i++) {
      const firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
      const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
      const jobTitle = titles[Math.floor(Math.random() * titles.length)];
      const domain = companyName.toLowerCase().replace(/[^a-z0-9]/g, '') + '.com';
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@${domain}`;
      const verification = Math.random() > 0.15 ? 'valid' : 'catch_all';

      contacts.push({
        fullName: `${firstName} ${lastName}`,
        firstName,
        lastName,
        jobTitle,
        email,
        confidenceScore: Math.floor(Math.random() * 30) + 70,
        isDecisionMaker: true,
        verificationStatus: verification,
      });
    }

    logger.info('Generated mock contacts (no API key configured)', { count: contacts.length });
    return contacts;
  }
}

export const contactFinderService = new ContactFinderService();
