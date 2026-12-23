import { describe, expect, it } from 'vitest'
import { parsePublicJobPostings } from '../src/services/job-posting-scraper.js'

describe('public job posting scraper', () => {
  it('parses a public source payload and normalizes global regions', () => {
    expect(parsePublicJobPostings({
      jobs: [{
        id: 42,
        url: 'https://example.test/jobs/42',
        title: 'Backend Engineer',
        description: 'Build APIs using Python.',
        candidate_required_location: 'Worldwide',
        publication_date: '2026-12-23T09:00:00Z',
      }],
    })).toEqual([
      {
        sourceId: '42',
        sourceUrl: 'https://example.test/jobs/42',
        title: 'Backend Engineer',
        description: 'Build APIs using Python.',
        region: 'GLOBAL',
        publishedAt: new Date('2026-12-23T09:00:00Z'),
      },
    ])
  })

  it('maps regional source locations to stable trend regions', () => {
    expect(parsePublicJobPostings([{
      id: 'us-1',
      url: 'https://example.test/jobs/us-1',
      title: 'Engineer',
      description: 'Use TypeScript.',
      location: 'United States',
      publishedAt: '2026-12-23T09:00:00Z',
    }])[0]?.region).toBe('US')
  })

  it('treats timezone-less publication dates as UTC', () => {
    expect(parsePublicJobPostings([{
      id: 'utc-1',
      url: 'https://example.test/jobs/utc-1',
      title: 'Engineer',
      description: 'Use TypeScript.',
      publishedAt: '2026-12-23T09:00:00',
    }])[0]?.publishedAt.toISOString()).toBe('2026-12-23T09:00:00.000Z')
  })
})
