import { z } from 'zod'
import type { ExtractedPostingSkill, TrendSkillCategory } from '../models/job-posting.js'

export interface TaxonomySkill {
  canonicalId: string
  canonicalName: string
  aliases: string[]
  category: TrendSkillCategory
}

type SkillClassifier = (
  text: string,
  taxonomy: TaxonomySkill[],
) => Promise<ExtractedPostingSkill[]>

const llmResponseSchema = z.object({
  skillNames: z.array(z.string().trim().min(1)),
}).strict()

function normalizedTerm(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('en-US').replace(/\s+/g, ' ').trim()
}

function escapedRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function extractSkillsFromDictionary(
  text: string,
  taxonomy: TaxonomySkill[],
): ExtractedPostingSkill[] {
  const normalizedText = normalizedTerm(text)
  const termOwners = new Map<string, TaxonomySkill>()

  for (const skill of taxonomy) {
    for (const term of [skill.canonicalName, ...skill.aliases]) {
      termOwners.set(normalizedTerm(term), skill)
    }
  }

  const matches = new Map<string, ExtractedPostingSkill>()
  const terms = [...termOwners.keys()].sort((left, right) => right.length - left.length)

  for (const term of terms) {
    const owner = termOwners.get(term)
    if (!owner) {
      continue
    }

    const pattern = new RegExp(`(^|[^a-z0-9])${escapedRegex(term)}(?![a-z0-9])`, 'i')
    if (pattern.test(normalizedText)) {
      matches.set(owner.canonicalId, {
        canonicalId: owner.canonicalId,
        canonicalName: owner.canonicalName,
        category: owner.category,
      })
    }
  }

  return [...matches.values()]
}

async function classifySkillsWithGroq(
  text: string,
  taxonomy: TaxonomySkill[],
): Promise<ExtractedPostingSkill[]> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) {
    return []
  }

  const model = process.env.GROQ_MODEL ?? 'openai/gpt-oss-20b'
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'Extract only software skills, tools, and methodologies explicitly present in the job description. Return JSON with a skillNames array of the exact skill names found.',
        },
        {
          role: 'user',
          content: text.slice(0, 12_000),
        },
      ],
    }),
  })

  if (!response.ok) {
    throw new Error(`Groq skill classification failed with status ${response.status}`)
  }

  const payload = await response.json() as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const content = payload.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('Groq skill classification returned no content')
  }

  const parsed = llmResponseSchema.parse(JSON.parse(content))
  const termOwners = new Map<string, TaxonomySkill>()
  for (const skill of taxonomy) {
    for (const term of [skill.canonicalName, ...skill.aliases]) {
      termOwners.set(normalizedTerm(term), skill)
    }
  }

  const matches = new Map<string, ExtractedPostingSkill>()
  for (const skillName of parsed.skillNames) {
    const skill = termOwners.get(normalizedTerm(skillName))
    if (skill) {
      matches.set(skill.canonicalId, {
        canonicalId: skill.canonicalId,
        canonicalName: skill.canonicalName,
        category: skill.category,
      })
    }
  }
  return [...matches.values()]
}

export async function extractSkillsWithFallback(
  text: string,
  taxonomy: TaxonomySkill[],
  classifier: SkillClassifier = classifySkillsWithGroq,
): Promise<ExtractedPostingSkill[]> {
  const dictionaryMatches = extractSkillsFromDictionary(text, taxonomy)
  if (dictionaryMatches.length > 0 || !process.env.GROQ_API_KEY) {
    return dictionaryMatches
  }

  try {
    return await classifier(text, taxonomy)
  } catch (error) {
    console.error('Groq skill fallback failed; using dictionary matches', error)
    return dictionaryMatches
  }
}
