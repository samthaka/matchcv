import { z } from 'zod'
import { JobPostingModel } from '../models/job-posting.js'
import { SkillTaxonomyModel } from '../models/skill-taxonomy.js'
import { extractSkillsWithFallback, type TaxonomySkill } from './skill-extractor.js'

export interface ScrapedJobPosting {
  sourceId: string
  sourceUrl: string
  title: string
  description: string
  region: string
  publishedAt: Date
}

const sourceJobSchema = z.object({
  id: z.union([z.string(), z.number()]),
  url: z.string().url(),
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  region: z.string().trim().min(1).optional(),
  location: z.string().trim().min(1).optional(),
  candidate_required_location: z.string().trim().min(1).optional(),
  publishedAt: z.string().min(1).refine((value) => !Number.isNaN(Date.parse(value))).optional(),
  publication_date: z.string().min(1).refine((value) => !Number.isNaN(Date.parse(value))).optional(),
}).passthrough()

function normalizedRegion(value?: string): string {
  const normalized = value?.normalize('NFKC').trim().toLowerCase() ?? ''
  if (!normalized || normalized === 'worldwide' || normalized === 'global') {
    return 'GLOBAL'
  }
  if (/united states|usa|u\.s\.a|america/.test(normalized)) {
    return 'US'
  }
  if (/europe|eu/.test(normalized)) {
    return 'EU'
  }
  if (/asia|pacific|apac/.test(normalized)) {
    return 'APAC'
  }
  return value!.normalize('NFKC').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-')
}

function parsePublicationDate(value: string): Date {
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  return new Date(hasTimezone ? value : `${value}Z`)
}

export function parsePublicJobPostings(payload: unknown): ScrapedJobPosting[] {
  const source = z.union([
    z.array(sourceJobSchema),
    z.object({ jobs: z.array(sourceJobSchema) }).passthrough(),
  ]).parse(payload)
  const jobs = Array.isArray(source) ? source : source.jobs

  return jobs.map((job) => {
    const dateValue = job.publishedAt ?? job.publication_date
    if (!dateValue) {
      throw new Error(`Job posting ${job.id} has no publication date`)
    }

    return {
      sourceId: String(job.id),
      sourceUrl: job.url,
      title: job.title,
      description: job.description,
      region: normalizedRegion(job.region ?? job.candidate_required_location ?? job.location),
      publishedAt: parsePublicationDate(dateValue),
    }
  })
}

export async function fetchPublicJobPostings(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ScrapedJobPosting[]> {
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(`Public job source failed with status ${response.status}`)
  }
  return parsePublicJobPostings(await response.json())
}

export async function processPublicJobPostings(
  sourceUrl = process.env.JOB_POSTINGS_URL ?? 'https://remotive.com/api/remote-jobs',
  sourceName = process.env.JOB_POSTINGS_SOURCE ?? 'remotive',
): Promise<number> {
  const [postings, taxonomy] = await Promise.all([
    fetchPublicJobPostings(sourceUrl),
    SkillTaxonomyModel.find()
      .select({ _id: 0, canonicalId: 1, canonicalName: 1, aliases: 1, category: 1 })
      .lean<TaxonomySkill[]>(),
  ])

  const operations = []
  for (const posting of postings) {
    const skills = await extractSkillsWithFallback(posting.description, taxonomy)
    operations.push({
      updateOne: {
        filter: { sourceId: `${sourceName}:${posting.sourceId}` },
        update: {
          $set: {
            sourceId: `${sourceName}:${posting.sourceId}`,
            source: sourceName,
            sourceUrl: posting.sourceUrl,
            title: posting.title,
            description: posting.description,
            region: posting.region,
            publishedAt: posting.publishedAt,
            skills,
          },
        },
        upsert: true,
      },
    })
  }

  if (operations.length === 0) {
    return 0
  }

  await JobPostingModel.bulkWrite(operations)
  return operations.length
}
