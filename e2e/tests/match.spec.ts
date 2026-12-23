import { expect, test } from '@playwright/test'
import { apiBaseUrl, createVerifiedUser } from '../support/helpers'

test.describe('Job match workflows', () => {
  test('analyzes a job description for a saved resume', async ({ page }) => {
    const user = await createVerifiedUser('StrongPassword123!', 'match')

    const loginResponse = await page.request.post(`${apiBaseUrl}/api/v1/auth/login`, {
      data: {
        email: user.email,
        password: user.password,
      },
    })
    expect(loginResponse.ok()).toBeTruthy()
    const loginJson = (await loginResponse.json()) as { accessToken?: string }
    if (!loginJson.accessToken) {
      throw new Error('Expected access token from login response')
    }

    const resumeResponse = await page.request.post(`${apiBaseUrl}/api/v1/resumes`, {
      headers: {
        Authorization: `Bearer ${loginJson.accessToken}`,
      },
      data: {
        title: 'Backend Engineer Resume',
        professionalSummary: 'Backend engineer with experience in APIs and data systems.',
        template: {
          name: 'Classic',
          fontFamily: 'Helvetica',
          fontSize: 10,
          accentColor: '#365fce',
          textColor: '#17213a',
          backgroundColor: '#ffffff',
          layout: 'single-column',
        },
        personalInfo: {
          fullName: 'Alex Candidate',
          email: 'alex@example.test',
          linkedinUrl: null,
          githubUrl: null,
          portfolioUrl: null,
        },
        workExperience: [
          {
            company: 'Example Inc',
            position: 'Backend Engineer',
            title: null,
            startDate: '2022',
            endDate: null,
            isCurrent: true,
            bullets: ['Built Node.js APIs and improved reliability.'],
          },
        ],
        education: [
          {
            institution: 'Example University',
            award: 'BSc',
            fieldOfStudy: 'Computer Science',
            graduationYear: 2021,
          },
        ],
        skills: ['Node.js', 'TypeScript', 'PostgreSQL'],
      },
    })
    expect(resumeResponse.ok()).toBeTruthy()
    const resumeJson = (await resumeResponse.json()) as { resume?: { id: string } }
    const resumeId = resumeJson.resume?.id
    if (!resumeId) {
      throw new Error('Expected created resume id')
    }

    await page.route('**/api/v1/match/analyze', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          matchScore: 62,
          proposedMatchScore: 78,
          scoreConfidence: 84,
          scoreMethod: 'weighted_requirement_coverage',
          analysisStatus: 'completed',
          requirements: [
            {
              text: 'Experience with Node.js APIs',
              normalizedTerm: 'Node.js',
              category: 'hard_skill',
              importance: 'required',
              confidence: 0.95,
              status: 'matched',
              evidence: ['Built Node.js APIs and improved reliability.'],
              minimumYears: null,
            },
            {
              text: 'Experience with distributed systems',
              normalizedTerm: 'Distributed systems',
              category: 'hard_skill',
              importance: 'preferred',
              confidence: 0.9,
              status: 'missing',
              evidence: [],
              minimumYears: null,
            },
          ],
          taxonomyUpdates: {
            addedSkills: 0,
            addedAliases: 0,
          },
          matchedHardSkills: ['Node.js', 'TypeScript'],
          missingCriticalKeywords: ['Distributed systems'],
          bulletPointRewrites: [],
        }),
      })
    })

    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()

    await page.getByRole('button', { name: /^Match$/i }).click()
    await expect(page.getByRole('heading', { name: 'Match a job.' })).toBeVisible()

    await page.getByLabel('Resume', { exact: true }).selectOption(resumeId)
    await page.getByLabel('Job description').fill(
      'We are looking for a backend engineer with Node.js experience and knowledge of distributed systems.',
    )
    await page.getByRole('button', { name: 'Analyze match', exact: true }).click()

    await expect(page.getByRole('heading', { name: '62%' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '78%' })).toBeVisible()
    await expect(page.getByText('Distributed systems').first()).toBeVisible()
  })
})
