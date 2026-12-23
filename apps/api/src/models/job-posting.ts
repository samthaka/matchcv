import { Schema, model } from 'mongoose'

export type TrendSkillCategory = 'hard_skill' | 'soft_skill' | 'tool'

export interface ExtractedPostingSkill {
  canonicalId: string
  canonicalName: string
  category: TrendSkillCategory
}

export interface JobPosting {
  sourceId: string
  source: string
  sourceUrl: string
  title: string
  description: string
  region: string
  publishedAt: Date
  skills: ExtractedPostingSkill[]
  createdAt: Date
  updatedAt: Date
}

const extractedPostingSkillSchema = new Schema<ExtractedPostingSkill>(
  {
    canonicalId: { type: String, required: true },
    canonicalName: { type: String, required: true },
    category: {
      type: String,
      enum: ['hard_skill', 'soft_skill', 'tool'],
      required: true,
    },
  },
  { _id: false },
)

const jobPostingSchema = new Schema<JobPosting>(
  {
    sourceId: { type: String, required: true, unique: true },
    source: { type: String, required: true },
    sourceUrl: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    region: { type: String, required: true, index: true },
    publishedAt: { type: Date, required: true },
    skills: { type: [extractedPostingSkillSchema], default: [] },
  },
  { timestamps: true },
)

jobPostingSchema.index({ region: 1, publishedAt: -1, 'skills.canonicalId': 1 })
jobPostingSchema.index({ source: 1, publishedAt: -1 })

export const JobPostingModel = model<JobPosting>('JobPosting', jobPostingSchema)
