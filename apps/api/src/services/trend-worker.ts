import { Queue, Worker } from 'bullmq'
import { processPublicJobPostings } from './job-posting-scraper.js'

const queueName = 'matchcv-trends'
const jobName = 'scrape-public-job-postings'

function redisConnection(): { url: string } {
  return { url: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379' }
}

export interface TrendWorkerHandle {
  close(): Promise<void>
}

export async function startTrendWorker(): Promise<TrendWorkerHandle | null> {
  if (process.env.TRENDS_WORKER_ENABLED === 'false') {
    return null
  }

  const queue = new Queue(queueName, { connection: redisConnection() })
  const worker = new Worker(
    queueName,
    async () => {
      await processPublicJobPostings()
    },
    {
      connection: redisConnection(),
      concurrency: 1,
    },
  )

  worker.on('failed', (job, error) => {
    console.error(`Trend scraper job ${job?.id ?? 'unknown'} failed`, error)
  })
  worker.on('error', (error) => {
    console.error('Trend scraper worker error', error)
  })

  try {
    await queue.upsertJobScheduler(
      'scheduled-public-job-scrape',
      { pattern: process.env.TRENDS_SCRAPE_CRON ?? '0 */6 * * *' },
      {
        name: jobName,
        data: {},
        opts: {
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      },
    )
    await queue.add(jobName, {}, {
      removeOnComplete: 100,
      removeOnFail: 100,
    })
  } catch (error) {
    await worker.close()
    await queue.close()
    throw error
  }

  return {
    async close(): Promise<void> {
      await worker.close()
      await queue.close()
    },
  }
}
