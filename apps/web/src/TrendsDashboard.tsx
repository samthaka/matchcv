import { useEffect, useState } from 'react'
import { z } from 'zod'
import './TrendsDashboard.css'

const trendCategorySchema = z.enum(['hard_skill', 'soft_skill', 'tool'])
const trendResponseSchema = z.object({
  region: z.string(),
  windowDays: z.number().int().positive(),
  trends: z.array(z.object({
    canonicalId: z.string(),
    name: z.string(),
    category: trendCategorySchema,
    count: z.number().int().nonnegative(),
  }).strict()).max(100),
}).strict()

type TrendCategory = z.infer<typeof trendCategorySchema>
type TrendResponse = z.infer<typeof trendResponseSchema>

const regions = ['GLOBAL', 'US', 'EU', 'APAC'] as const
const categories: Array<{ value: 'all' | TrendCategory; label: string }> = [
  { value: 'all', label: 'All categories' },
  { value: 'hard_skill', label: 'Hard skills' },
  { value: 'tool', label: 'Tools' },
  { value: 'soft_skill', label: 'Soft skills' },
]
const windows = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
] as const

function categoryLabel(category: TrendCategory): string {
  if (category === 'hard_skill') {
    return 'Hard skill'
  }
  if (category === 'tool') {
    return 'Tool'
  }
  return 'Soft skill'
}

export function TrendsDashboard() {
  const [region, setRegion] = useState<(typeof regions)[number]>('GLOBAL')
  const [category, setCategory] = useState<'all' | TrendCategory>('all')
  const [windowDays, setWindowDays] = useState('30')
  const [data, setData] = useState<TrendResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const params = new URLSearchParams({
      region,
      limit: '20',
      windowDays,
    })
    if (category !== 'all') {
      params.set('category', category)
    }

    fetch(`/api/v1/trends/skills?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        let payload: unknown
        try {
          payload = await response.json()
        } catch {
          throw new Error('The server returned an invalid trends response.')
        }

        if (!response.ok) {
          const message = typeof payload === 'object'
            && payload !== null
            && 'error' in payload
            && typeof payload.error === 'string'
            ? payload.error
            : 'We couldn’t load skill trends.'
          throw new Error(message)
        }

        const parsed = trendResponseSchema.safeParse(payload)
        if (!parsed.success) {
          throw new Error('The server returned incomplete skill trends.')
        }
        if (active) {
          setData(parsed.data)
        }
      })
      .catch((requestError: unknown) => {
        if (active && !(requestError instanceof DOMException && requestError.name === 'AbortError')) {
          setError(requestError instanceof Error
            ? requestError.message
            : 'We couldn’t reach the server. Check your connection and try again.')
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [category, region, reload, windowDays])

  const trends = data?.trends ?? []
  const maxCount = Math.max(1, ...trends.map((trend) => trend.count))
  const highestCount = trends[0]?.count ?? 0

  return (
    <>
      <div className="workspace-page-heading trends-page-heading">
        <p className="form-eyebrow">MARKET INTELLIGENCE</p>
        <h1>Trending skills.</h1>
        <p className="form-description">
          See which technologies and methods are appearing in recent job postings.
        </p>
      </div>

      <section className="trends-filter-panel" aria-label="Skill trend filters">
        <div className="trends-filter">
          <label htmlFor="trends-region">Region</label>
          <select
            disabled={loading}
            id="trends-region"
            onChange={(event) => {
              setLoading(true)
              setError('')
              setRegion(event.target.value as (typeof regions)[number])
            }}
            value={region}
          >
            {regions.map((value) => (
              <option key={value} value={value}>{value === 'GLOBAL' ? 'Global' : value}</option>
            ))}
          </select>
        </div>

        <div className="trends-filter">
          <label htmlFor="trends-category">Category</label>
          <select
            disabled={loading}
            id="trends-category"
            onChange={(event) => {
              setLoading(true)
              setError('')
              setCategory(event.target.value as 'all' | TrendCategory)
            }}
            value={category}
          >
            {categories.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        <div className="trends-filter">
          <label htmlFor="trends-window">Time window</label>
          <select
            disabled={loading}
            id="trends-window"
            onChange={(event) => {
              setLoading(true)
              setError('')
              setWindowDays(event.target.value)
            }}
            value={windowDays}
          >
            {windows.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        <button
          className="trends-refresh"
          disabled={loading}
          onClick={() => {
            setLoading(true)
            setError('')
            setReload((value) => value + 1)
          }}
          type="button"
        >
          <span aria-hidden="true">↻</span>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </section>

      {error && (
        <div className="trends-error" role="alert">
          <strong>Trends unavailable</strong>
          <p>{error}</p>
          <button
            onClick={() => {
              setLoading(true)
              setError('')
              setReload((value) => value + 1)
            }}
            type="button"
          >
            Try again
          </button>
        </div>
      )}

      {!error && loading && (
        <section className="trends-loading" aria-label="Loading skill trends" aria-live="polite">
          <span aria-hidden="true" />
          <p>Analyzing current job postings…</p>
        </section>
      )}

      {!error && !loading && trends.length === 0 && (
        <section className="trends-empty">
          <span aria-hidden="true">↗</span>
          <h2>No trends for these filters</h2>
          <p>Try another region, category, or time window.</p>
        </section>
      )}

      {!error && !loading && trends.length > 0 && (
        <>
          <section className="trends-summary" aria-label="Trend summary">
            <div>
              <p>Top skill</p>
              <strong>{trends[0]?.name}</strong>
              <span>{highestCount} job postings</span>
            </div>
            <div>
              <p>Skills tracked</p>
              <strong>{trends.length}</strong>
              <span>in the selected window</span>
            </div>
            <div>
              <p>Market view</p>
              <strong>{region === 'GLOBAL' ? 'Global' : region}</strong>
              <span>{data?.windowDays ?? windowDays} days</span>
            </div>
          </section>

          <section className="trends-ranking" aria-labelledby="trends-ranking-title">
            <div className="trends-ranking-heading">
              <div>
                <p className="workspace-section-kicker">TOP DEMAND</p>
                <h2 id="trends-ranking-title">Most requested skills</h2>
              </div>
              <span>Ranked by posting frequency</span>
            </div>

            <ol>
              {trends.map((trend, index) => (
                <li key={trend.canonicalId}>
                  <span className="trends-rank">{String(index + 1).padStart(2, '0')}</span>
                  <div className="trends-skill">
                    <div className="trends-skill-label">
                      <strong>{trend.name}</strong>
                      <span className={`trends-category trends-category-${trend.category}`}>
                        {categoryLabel(trend.category)}
                      </span>
                    </div>
                    <div
                      aria-label={`${trend.name}: ${trend.count} postings`}
                      aria-valuemax={maxCount}
                      aria-valuemin={0}
                      aria-valuenow={trend.count}
                      className="trends-bar"
                      role="meter"
                    >
                      <span style={{ width: `${Math.max(4, (trend.count / maxCount) * 100)}%` }} />
                    </div>
                  </div>
                  <strong className="trends-count">{trend.count}</strong>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </>
  )
}
