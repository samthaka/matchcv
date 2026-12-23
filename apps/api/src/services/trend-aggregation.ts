import { JobPostingModel, type TrendSkillCategory } from '../models/job-posting.js'

export interface SkillTrend {
  canonicalId: string
  name: string
  category: TrendSkillCategory
  count: number
}

interface TrendAggregationResult {
  _id: string
  name: string
  category: TrendSkillCategory
  count: number
}

export async function aggregateSkillTrends(
  region: string,
  limit: number,
  windowDays: number,
  category?: TrendSkillCategory,
): Promise<SkillTrend[]> {
  const cutoff = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000)
  const match: Record<string, unknown> = {
    region,
    publishedAt: { $gte: cutoff },
  }
  if (category) {
    match['skills.category'] = category
  }

  const results = await JobPostingModel.aggregate<TrendAggregationResult>([
    { $match: match },
    { $unwind: '$skills' },
    ...(category ? [{ $match: { 'skills.category': category } }] : []),
    {
      $group: {
        _id: '$skills.canonicalId',
        name: { $first: '$skills.canonicalName' },
        category: { $first: '$skills.category' },
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1, name: 1 } },
    { $limit: limit },
  ])

  return results.map((result) => ({
    canonicalId: result._id,
    name: result.name,
    category: result.category,
    count: result.count,
  }))
}
