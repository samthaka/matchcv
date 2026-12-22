import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { createClientMock, redisClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  redisClientMock: {
    on: vi.fn(),
    connect: vi.fn(),
    isReady: true,
    get: vi.fn(),
    setEx: vi.fn(),
    del: vi.fn(),
    quit: vi.fn(),
  },
}))

vi.mock('redis', () => ({
  createClient: createClientMock,
}))

describe('Redis service', () => {
  const initialRedisUrl = process.env.REDIS_URL

  beforeEach(() => {
    vi.resetModules()
    createClientMock.mockReset()
    redisClientMock.on.mockReset()
    redisClientMock.connect.mockReset()
    redisClientMock.get.mockReset()
    redisClientMock.setEx.mockReset()
    redisClientMock.del.mockReset()
    redisClientMock.quit.mockReset()
    redisClientMock.isReady = true
    redisClientMock.connect.mockResolvedValue(undefined)
    redisClientMock.get.mockResolvedValue('cached-value')
    redisClientMock.setEx.mockResolvedValue('OK')
    redisClientMock.del.mockResolvedValue(1)
    redisClientMock.quit.mockResolvedValue('OK')
    createClientMock.mockReturnValue(redisClientMock)
  })

  afterEach(() => {
    if (initialRedisUrl === undefined) {
      delete process.env.REDIS_URL
    } else {
      process.env.REDIS_URL = initialRedisUrl
    }
  })

  it('connects and performs cache operations', async () => {
    process.env.REDIS_URL = 'redis://cache.example.test:6379'
    const redisService = await import('../src/services/redis.js')

    await redisService.connectRedis()
    await expect(redisService.getRedisValue('cache-key')).resolves.toBe('cached-value')
    await redisService.setRedisValue('cache-key', 'new-value', 300)
    await redisService.deleteRedisValue('cache-key')

    expect(createClientMock).toHaveBeenCalledWith({
      url: 'redis://cache.example.test:6379',
    })
    expect(redisClientMock.connect).toHaveBeenCalledOnce()
    expect(redisClientMock.get).toHaveBeenCalledWith('cache-key')
    expect(redisClientMock.setEx).toHaveBeenCalledWith('cache-key', 300, 'new-value')
    expect(redisClientMock.del).toHaveBeenCalledWith('cache-key')
  })
})
