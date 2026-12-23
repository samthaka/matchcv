import { createClient, type RedisClientType } from 'redis'

let redisClient: RedisClientType | null = null

function getRedisUrl(): string {
  return process.env.REDIS_URL ?? 'redis://127.0.0.1:6379'
}

export async function connectRedis(): Promise<void> {
  if (redisClient?.isReady) {
    return
  }

  const client = createClient({ url: getRedisUrl() })
  client.on('error', (error: Error) => {
    console.error('Redis connection error', error)
  })

  await client.connect()
  redisClient = client
}

export function isRedisConnected(): boolean {
  return redisClient?.isReady ?? false
}

export async function getRedisValue(key: string): Promise<string | null> {
  if (!redisClient?.isReady) {
    return null
  }

  try {
    return await redisClient.get(key)
  } catch (error) {
    console.error(`Could not read Redis key "${key}"`, error)
    return null
  }
}

export async function setRedisValue(
  key: string,
  value: string,
  ttlSeconds: number,
): Promise<void> {
  if (!redisClient?.isReady) {
    return
  }

  try {
    await redisClient.setEx(key, ttlSeconds, value)
  } catch (error) {
    console.error(`Could not write Redis key "${key}"`, error)
  }
}

export async function deleteRedisValue(key: string): Promise<void> {
  if (!redisClient?.isReady) {
    return
  }

  try {
    await redisClient.del(key)
  } catch (error) {
    console.error(`Could not delete Redis key "${key}"`, error)
  }
}

export async function disconnectRedis(): Promise<void> {
  if (!redisClient) {
    return
  }

  await redisClient.quit()
  redisClient = null
}
