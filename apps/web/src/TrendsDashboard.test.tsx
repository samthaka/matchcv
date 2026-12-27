import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TrendsDashboard } from './TrendsDashboard'

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('TrendsDashboard', () => {
  it('loads global trends and displays ranked skill demand', async () => {
    fetchMock.mockResolvedValueOnce(response({
      region: 'GLOBAL',
      windowDays: 30,
      trends: [
        {
          canonicalId: 'javascript',
          name: 'JavaScript',
          category: 'hard_skill',
          count: 8,
        },
        {
          canonicalId: 'docker',
          name: 'Docker',
          category: 'tool',
          count: 5,
        },
      ],
    }))

    render(<TrendsDashboard />)

    expect(await screen.findByRole('heading', { name: 'Most requested skills' })).toBeInTheDocument()
    expect(screen.getAllByText('JavaScript')).toHaveLength(2)
    expect(screen.getAllByText('Docker')).toHaveLength(1)
    expect(screen.getAllByText('8')).toHaveLength(1)
    expect(screen.getAllByText('5')).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/trends/skills?region=GLOBAL&limit=20&windowDays=30',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('reloads trends when region, category, and time window change', async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('region=US') && url.includes('category=hard_skill') && url.includes('windowDays=7')) {
        return response({
          region: 'US',
          windowDays: 7,
          trends: [{
            canonicalId: 'typescript',
            name: 'TypeScript',
            category: 'hard_skill',
            count: 3,
          }],
        })
      }
      return response({
        region: 'GLOBAL',
        windowDays: 30,
        trends: [],
      })
    })

    render(<TrendsDashboard />)
    await screen.findByRole('heading', { name: 'No trends for these filters' })

    await user.selectOptions(screen.getByLabelText('Region'), 'US')
    await user.selectOptions(screen.getByLabelText('Category'), 'hard_skill')
    await user.selectOptions(screen.getByLabelText('Time window'), '7')

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/trends/skills?region=US&limit=20&windowDays=7&category=hard_skill',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    ))
    expect((await screen.findAllByText('TypeScript')).length).toBeGreaterThan(0)
  })

  it('shows an actionable error when the API response is invalid', async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(response({ trends: [] }, 200))
      .mockResolvedValueOnce(response({
        region: 'GLOBAL',
        windowDays: 30,
        trends: [],
      }))

    render(<TrendsDashboard />)
    expect(await screen.findByRole('alert')).toHaveTextContent('incomplete skill trends')

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'No trends for these filters' })).toBeInTheDocument()
  })
})
