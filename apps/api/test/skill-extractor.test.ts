import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  extractSkillsFromDictionary,
  extractSkillsWithFallback,
  type TaxonomySkill,
} from '../src/services/skill-extractor.js'

const taxonomy: TaxonomySkill[] = [
  {
    canonicalId: 'javascript',
    canonicalName: 'JavaScript',
    aliases: ['JS'],
    category: 'hard_skill',
  },
  {
    canonicalId: 'docker',
    canonicalName: 'Docker',
    aliases: [],
    category: 'tool',
  },
]

const initialGroqApiKey = process.env.GROQ_API_KEY

afterEach(() => {
  if (initialGroqApiKey === undefined) {
    delete process.env.GROQ_API_KEY
  } else {
    process.env.GROQ_API_KEY = initialGroqApiKey
  }
})

describe('skill extraction', () => {
  it('matches canonical names and aliases without duplicate results', () => {
    expect(extractSkillsFromDictionary(
      'We use JavaScript, JS, and Docker.',
      taxonomy,
    )).toEqual([
      { canonicalId: 'javascript', canonicalName: 'JavaScript', category: 'hard_skill' },
      { canonicalId: 'docker', canonicalName: 'Docker', category: 'tool' },
    ])
  })

  it('maps Groq skill names back to the local taxonomy', async () => {
    process.env.GROQ_API_KEY = 'test-key'
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              skillNames: ['JavaScript', 'Unknown skill', 'JS'],
            }),
          },
        }],
      })),
    )

    await expect(extractSkillsWithFallback(
      'Build applications',
      taxonomy,
    )).resolves.toEqual([
      { canonicalId: 'javascript', canonicalName: 'JavaScript', category: 'hard_skill' },
    ])
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0]?.[1]?.body).not.toContain('canonicalId')
    fetchMock.mockRestore()
  })

  it('uses LLM classification only when dictionary matching finds nothing', async () => {
    process.env.GROQ_API_KEY = 'test-key'
    const classifier = vi.fn().mockResolvedValue([
      { canonicalId: 'docker', canonicalName: 'Docker', category: 'tool' },
    ])

    await expect(extractSkillsWithFallback(
      'Container orchestration experience',
      taxonomy,
      classifier,
    )).resolves.toEqual([
      { canonicalId: 'docker', canonicalName: 'Docker', category: 'tool' },
    ])
    expect(classifier).toHaveBeenCalledOnce()

    await extractSkillsWithFallback('JavaScript developer', taxonomy, classifier)
    expect(classifier).toHaveBeenCalledOnce()
  })

  it('keeps dictionary matches when the LLM fallback fails', async () => {
    process.env.GROQ_API_KEY = 'test-key'
    const classifier = vi.fn().mockRejectedValue(new Error('provider unavailable'))
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await expect(extractSkillsWithFallback(
      'JavaScript developer',
      taxonomy,
      classifier,
    )).resolves.toEqual([
      { canonicalId: 'javascript', canonicalName: 'JavaScript', category: 'hard_skill' },
    ])
    expect(classifier).not.toHaveBeenCalled()

    await expect(extractSkillsWithFallback(
      'Build applications',
      taxonomy,
      classifier,
    )).resolves.toEqual([])
    expect(consoleError).toHaveBeenCalledOnce()
    consoleError.mockRestore()
  })
})
