import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { getRedisValueMock, setRedisValueMock, deleteRedisValueMock } = vi.hoisted(() => ({
  getRedisValueMock: vi.fn(),
  setRedisValueMock: vi.fn(),
  deleteRedisValueMock: vi.fn(),
}))

vi.mock('../src/services/redis.js', () => ({
  isRedisConnected: () => false,
  getRedisValue: getRedisValueMock,
  setRedisValue: setRedisValueMock,
  deleteRedisValue: deleteRedisValueMock,
}))

import { app } from '../src/app.js'
import { JobPostingModel } from '../src/models/job-posting.js'

let mongoServer: MongoMemoryServer

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create()
  await mongoose.connect(mongoServer.getUri())
  await JobPostingModel.init()
})

beforeEach(async () => {
  await JobPostingModel.deleteMany({})
  getRedisValueMock.mockReset()
  setRedisValueMock.mockReset()
  deleteRedisValueMock.mockReset()
  getRedisValueMock.mockResolvedValue(null)
  setRedisValueMock.mockResolvedValue(undefined)
})

afterAll(async () => {
  await mongoose.disconnect()
  await mongoServer.stop()
})

describe('GET /api/v1/trends/skills', () => {
  it('aggregates top skills for a region and caches the response for one hour', async () => {
    const now = new Date()
    await JobPostingModel.insertMany([
      {
        sourceId: 'remotive:1',
        source: 'remotive',
        sourceUrl: 'https://example.test/1',
        title: 'Frontend Engineer',
        description: 'JavaScript',
        region: 'GLOBAL',
        publishedAt: now,
        skills: [
          { canonicalId: 'javascript', canonicalName: 'JavaScript', category: 'hard_skill' },
        ],
      },
      {
        sourceId: 'remotive:2',
        source: 'remotive',
        sourceUrl: 'https://example.test/2',
        title: 'Software Engineer',
        description: 'JavaScript and Python',
        region: 'GLOBAL',
        publishedAt: now,
        skills: [
          { canonicalId: 'javascript', canonicalName: 'JavaScript', category: 'hard_skill' },
          { canonicalId: 'python', canonicalName: 'Python', category: 'hard_skill' },
        ],
      },
      {
        sourceId: 'remotive:3',
        source: 'remotive',
        sourceUrl: 'https://example.test/3',
        title: 'Platform Engineer',
        description: 'Docker',
        region: 'GLOBAL',
        publishedAt: now,
        skills: [
          { canonicalId: 'docker', canonicalName: 'Docker', category: 'tool' },
        ],
      },
    ])

    const response = await request(app)
      .get('/api/v1/trends/skills?region=GLOBAL&limit=2&windowDays=30')
      .expect(200)

    expect(response.body).toEqual({
      region: 'GLOBAL',
      windowDays: 30,
      trends: [
        { canonicalId: 'javascript', name: 'JavaScript', category: 'hard_skill', count: 2 },
        { canonicalId: 'docker', name: 'Docker', category: 'tool', count: 1 },
      ],
    })
    expect(setRedisValueMock).toHaveBeenCalledWith(
      'trends:skills:GLOBAL:all:30:2',
      JSON.stringify(response.body.trends),
      3600,
    )
  })

  it('filters by category and rejects invalid limits', async () => {
    await JobPostingModel.create({
      sourceId: 'remotive:tool',
      source: 'remotive',
      sourceUrl: 'https://example.test/tool',
      title: 'Platform Engineer',
      description: 'Docker',
      region: 'US',
      publishedAt: new Date(),
      skills: [
        { canonicalId: 'docker', canonicalName: 'Docker', category: 'tool' },
      ],
    })

    const response = await request(app)
      .get('/api/v1/trends/skills?region=US&category=tool&limit=20')
      .expect(200)

    expect(response.body.trends).toEqual([
      { canonicalId: 'docker', name: 'Docker', category: 'tool', count: 1 },
    ])
    await request(app)
      .get('/api/v1/trends/skills?region=GLOBAL&limit=0')
      .expect(400)
  })
})
