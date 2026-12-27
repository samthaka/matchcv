import { Router } from 'express'
import { z } from 'zod'
import { HttpError } from '../utils/http-error.js'
import {
  deleteRedisValue,
  getRedisValue,
  setRedisValue,
} from '../services/redis.js'
import { aggregateSkillTrends, type SkillTrend } from '../services/trend-aggregation.js'

const router = Router()
const cacheTtlSeconds = 60 * 60
const querySchema = z.object({
  region: z.string().trim().regex(/^[A-Z0-9_-]{2,20}$/i).transform((value) => value.toUpperCase()).default('GLOBAL'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  windowDays: z.coerce.number().int().min(1).max(365).default(30),
  category: z.enum(['hard_skill', 'soft_skill', 'tool']).optional(),
}).strict()
const cachedTrendsSchema = z.array(z.object({
  canonicalId: z.string(),
  name: z.string(),
  category: z.enum(['hard_skill', 'soft_skill', 'tool']),
  count: z.number().int().nonnegative(),
}).strict())

function cacheKey(region: string, limit: number, windowDays: number, category?: string): string {
  return `trends:skills:${region}:${category ?? 'all'}:${windowDays}:${limit}`
}

router.get('/skills', async (request, response) => {
  const parsed = querySchema.safeParse(request.query)
  if (!parsed.success) {
    throw new HttpError(400, 'Trend filters are invalid', parsed.error.issues)
  }

  const { region, limit, windowDays, category } = parsed.data
  const key = cacheKey(region, limit, windowDays, category)
  const cached = await getRedisValue(key)
  if (cached !== null) {
    try {
      const trends = cachedTrendsSchema.parse(JSON.parse(cached))
      response.json({ region, windowDays, trends })
      return
    } catch (error) {
      console.error(`Ignoring invalid trend cache "${key}"`, error)
      await deleteRedisValue(key)
    }
  }

  const trends: SkillTrend[] = await aggregateSkillTrends(
    region,
    limit,
    windowDays,
    category,
  )
  await setRedisValue(key, JSON.stringify(trends), cacheTtlSeconds)
  response.json({ region, windowDays, trends })
})

export { router as trendsRouter }
