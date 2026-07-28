import { config } from '@/lib/config';
import { companyRepo, leadRepo, settingRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import type { NewCompany } from '@/lib/db/schema';

export interface LeadCollectionParams {
  keyword: string;
  location: string;
  source: 'google_maps' | 'google_search' | 'apollo';
  limit?: number;
}

export interface CollectedBusiness {
  name: string;
  website: string;
  industry: string;
  city: string;
  country: string;
  phone?: string;
  source: 'google_maps' | 'google_search' | 'apollo';
}

/**
 * Lead Collection Service
 * Finds businesses using Google Maps API, Google Custom Search, or Apollo.
 * In production this hits the real APIs; in dev without keys it returns
 * realistic mock data so the pipeline can be exercised end-to-end.
 */
export class LeadCollectionService {
  async collectLeads(params: LeadCollectionParams): Promise<number> {
    logger.info('Starting lead collection', params);

    let businesses: CollectedBusiness[] = [];

    if (params.source === 'google_maps' && config.google.mapsApiKey && config.google.mapsApiKey !== 'dev_placeholder') {
      businesses = await this.collectFromGoogleMaps(params);
    } else if (params.source === 'google_search' && config.google.customSearchApiKey && config.google.customSearchApiKey !== 'dev_placeholder') {
      businesses = await this.collectFromGoogleSearch(params);
    } else if (params.source === 'apollo' && config.apollo.apiKey && config.apollo.apiKey !== 'dev_placeholder') {
      businesses = await this.collectFromApollo(params);
    } else {
      businesses = this.generateMockLeads(params);
    }

    let created = 0;
    for (const biz of businesses) {
      if (!biz.website || !biz.website.startsWith('http')) {
        biz.website = `https://${biz.name.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;
      }

      try {
        const company = await companyRepo.upsertByWebsite({
          name: biz.name,
          website: biz.website,
          industry: biz.industry,
          city: biz.city,
          country: biz.country,
          phone: biz.phone,
          source: biz.source,
        });

        const existingLeads = await leadRepo.list({
          page: 1,
          limit: 1,
          search: company.name,
        });
        if (existingLeads.total === 0) {
          await leadRepo.create({
            companyId: company.id,
            status: 'new',
            leadScore: 0,
          });
          created++;
        }
      } catch (error) {
        logger.warn('Failed to create lead', { name: biz.name, error: String(error) });
      }
    }

    logger.info('Lead collection complete', { collected: businesses.length, created });
    return created;
  }

  async runScheduledCollection(): Promise<void> {
    const enabledSetting = await settingRepo.get('lead_collection_enabled');
    if (!enabledSetting?.value) {
      logger.info('Lead collection is disabled');
      return;
    }

    const keywordsSetting = await settingRepo.get('lead_collection_keywords');
    const locationsSetting = await settingRepo.get('lead_collection_locations');

    const keywords: string[] = (keywordsSetting?.value as string[]) || [];
    const locations: string[] = (locationsSetting?.value as string[]) || [];

    if (keywords.length === 0 || locations.length === 0) {
      logger.warn('No keywords or locations configured for lead collection');
      return;
    }

    // Pick a random keyword + location combination
    const keyword = keywords[Math.floor(Math.random() * keywords.length)];
    const location = locations[Math.floor(Math.random() * locations.length)];
    const source: LeadCollectionParams['source'] = Math.random() > 0.5 ? 'google_maps' : 'google_search';

    await this.collectLeads({ keyword, location, source, limit: 20 });
  }

  private async collectFromGoogleMaps(params: LeadCollectionParams): Promise<CollectedBusiness[]> {
    const query = `${params.keyword} ${params.location}`;
    const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${config.google.mapsApiKey}`;

    try {
      const res = await fetch(url);
      const data = await res.json();

      if (data.status !== 'OK') {
        logger.warn('Google Maps API returned non-OK status', { status: data.status });
        return [];
      }

      return (data.results || []).slice(0, params.limit || 20).map((place: any): CollectedBusiness => ({
        name: place.name,
        website: place.website || '',
        industry: params.keyword,
        city: this.extractCity(place.formatted_address || place.vicinity || params.location),
        country: this.extractCountry(place.formatted_address || params.location),
        phone: place.formatted_phone_number,
        source: 'google_maps',
      }));
    } catch (error) {
      logger.error('Google Maps collection failed', { error: String(error) });
      return [];
    }
  }

  private async collectFromGoogleSearch(params: LeadCollectionParams): Promise<CollectedBusiness[]> {
    const query = `${params.keyword} ${params.location} site:*.com`;
    const url = `https://www.googleapis.com/customsearch/v1?key=${config.google.customSearchApiKey}&cx=${config.google.customSearchCx}&q=${encodeURIComponent(query)}&num=${params.limit || 10}`;

    try {
      const res = await fetch(url);
      const data = await res.json();

      return (data.items || []).slice(0, params.limit || 20).map((item: any): CollectedBusiness => ({
        name: this.extractBusinessName(item.title),
        website: item.link,
        industry: params.keyword,
        city: params.location.split(',')[0].trim(),
        country: params.location.split(',')[1]?.trim() || 'US',
        source: 'google_search',
      }));
    } catch (error) {
      logger.error('Google Search collection failed', { error: String(error) });
      return [];
    }
  }

  private async collectFromApollo(params: LeadCollectionParams): Promise<CollectedBusiness[]> {
    const url = 'https://api.apollo.io/v1/organizations/search';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify({
          api_key: config.apollo.apiKey,
          q_organization_keyword_tags: [params.keyword],
          per_page: params.limit || 20,
        }),
      });
      const data = await res.json();

      return (data.organizations || []).map((org: any): CollectedBusiness => ({
        name: org.name,
        website: org.website_url || org.domain,
        industry: org.industry || params.keyword,
        city: org.city,
        country: org.country,
        phone: org.phone,
        source: 'apollo',
      }));
    } catch (error) {
      logger.error('Apollo collection failed', { error: String(error) });
      return [];
    }
  }

  private generateMockLeads(params: LeadCollectionParams): CollectedBusiness[] {
    const city = params.location.split(',')[0].trim();
    const country = params.location.split(',')[1]?.trim() || 'US';
    const count = Math.min(params.limit || 10, 10);

    const suffixes = ['Co', 'Group', 'Solutions', 'Partners', 'Services', 'Studio', 'Works', 'Pro'];
    const businesses: CollectedBusiness[] = [];

    for (let i = 0; i < count; i++) {
      const baseName = params.keyword
        .split(' ')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join('');
      const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
      const num = Math.floor(Math.random() * 900) + 100;
      const name = `${baseName} ${suffix}`;
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');

      businesses.push({
        name,
        website: `https://${slug}.com`,
        industry: params.keyword,
        city,
        country,
        phone: `+1-${Math.floor(Math.random() * 900 + 100)}-${Math.floor(Math.random() * 900 + 100)}-${Math.floor(Math.random() * 9000 + 1000)}`,
        source: params.source,
      });
    }

    logger.info('Generated mock leads (no API key configured)', { count: businesses.length });
    return businesses;
  }

  private extractCity(address: string): string {
    const parts = address.split(',');
    return parts.length > 1 ? parts[parts.length - 3]?.trim() || parts[0].trim() : address;
  }

  private extractCountry(address: string): string {
    const parts = address.split(',').map((p) => p.trim());
    return parts[parts.length - 1] || 'US';
  }

  private extractBusinessName(title: string): string {
    return title.split(' - ')[0].split(' | ')[0].trim();
  }
}

export const leadCollectionService = new LeadCollectionService();
