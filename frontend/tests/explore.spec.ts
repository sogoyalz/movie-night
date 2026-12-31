import { test, expect, type Page } from '@playwright/test'
import { isPublicCatalog } from '../lib/catalog-cache'
import { ordinal } from '../lib/formatters'

const film = (id: number, extra = {}) => ({ id, tmdb_id: id, slug: `chat-${id}`, title: `Reel Film ${id}`, release_date: '2001-05-01', status: 'released', poster_url: null, backdrop_url: null, overview: 'A short story.', genres: ['Drama'], tmdb_popularity: 1, buzz_score: 0, hype_score: 0, franchise: null, studios: [], streaming_on: [], directors: ['Dee Rector'], cast: ['Ada Actor'], imdb_rating: null, rated: null, runtime: '100 min', rotten_tomatoes: null, logo_url: null, data_quality: 'sourced', field_sources: {}, last_verified_at: null, warnings: [], hook: `Fact number ${id}.`, ...extra })

async function mockReel(page: Page, pages = 3) {
  const asked: string[] = []
  await page.route('**/api/reel?**', route => {
    const query = new URL(route.request().url()).searchParams, number = Number(query.get('page'))
    asked.push(`${query.get('genre') ?? ''}:${number}`)
    return route.fulfill({ json: { items: Array.from({ length: 8 }, (_, i) => film((number - 1) * 8 + i)), next_page: number < pages ? number + 1 : null } })
  })
  return asked
}
const active = (page: Page) => page.locator('.reel-slide[data-active]')

test('the Reel moves one film at a time, loads more, and ends', async ({ page }) => {
  const asked = await mockReel(page, 2)
  await page.goto('/reel')
  await expect(active(page)).toHaveAttribute('aria-label', 'Reel Film 0')
  await expect(page.getByText('Fact number 0.')).toBeVisible()
  await page.getByRole('button', { name: 'Next film' }).click()
  await expect(active(page)).toHaveAttribute('aria-label', 'Reel Film 1')
  await page.keyboard.press('ArrowUp')
  await expect(active(page)).toHaveAttribute('aria-label', 'Reel Film 0')
  for (let i = 1; i < 16; i++) { await page.keyboard.press('ArrowDown'); await expect(active(page)).toHaveAttribute('aria-label', `Reel Film ${i}`) }
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('heading', { name: 'That’s every film here.' })).toBeInViewport()
  expect(asked.filter(entry => entry === ':2')).toHaveLength(1)
})

test('coming back to the Reel returns to the same film, and a genre starts afresh', async ({ page }) => {
  const asked = await mockReel(page)
  await page.goto('/reel')
  for (let i = 1; i <= 10; i++) { await expect(active(page)).toHaveAttribute('aria-label', `Reel Film ${i - 1}`); await page.keyboard.press('ArrowDown') }
  await expect(active(page)).toHaveAttribute('aria-label', 'Reel Film 10')
  await page.goto('/about')
  await page.goBack()
  await expect(active(page)).toHaveAttribute('aria-label', 'Reel Film 10')
  await expect(active(page).getByRole('heading')).toBeInViewport()
  await page.getByRole('button', { name: 'Horror', exact: true }).click()
  await expect(page).toHaveURL('/reel?genre=Horror')
  await expect(active(page)).toHaveAttribute('aria-label', 'Reel Film 0')
  expect(asked).toContain('Horror:1')
})

test('the Reel fits a phone and explains a failure', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockReel(page)
  await page.goto('/reel')
  const link = active(page).getByRole('link', { name: 'See the film' }), dock = page.getByRole('navigation', { name: 'Quick navigation' })
  await expect(link).toBeVisible()
  expect((await link.boundingBox())!.y + (await link.boundingBox())!.height).toBeLessThan((await dock.boundingBox())!.y)
  expect((await dock.boundingBox())!.height).toBeLessThan(90)
  await page.route('**/api/reel?**', route => route.fulfill({ status: 400, json: {} }))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'The Reel didn’t start' })).toBeVisible({ timeout: 15_000 })
})

test('a person page lists roles, filters by job and links onward', async ({ page }) => {
  await page.goto('/people/Ada%20Actor')
  await expect(page.getByRole('heading', { level: 1, name: 'Ada Actor' })).toBeVisible()
  await expect(page.locator('.credit-list li')).toHaveCount(1)
  await expect(page.locator('.credit-list')).toContainText('as Captain Test')
  await page.locator('.credit-list a').click()
  await expect(page).toHaveURL('/movies/chat-0')
  await page.goto('/people/Nobody%20Known')
  await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible()
})

test('box office charts switch, and say so when nothing is recorded', async ({ page }) => {
  await page.goto('/box-office')
  await expect(page.getByRole('heading', { name: 'Follow the money' })).toBeVisible()
  await page.getByRole('button', { name: 'Small budget, big hit' }).click()
  await expect(page.getByRole('button', { name: 'Small budget, big hit' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'No figures yet' })).toBeVisible()
})

test('exploring answers are shared but private ones are not', () => {
  for (const path of ['people', 'box-office', 'box-office/film/3', 'reel']) expect(isPublicCatalog(path), path).toBe(true)
  for (const path of ['people/export', 'reel/save', 'box-office/film/x']) expect(isPublicCatalog(path), path).toBe(false)
  expect([1, 2, 3, 4, 11, 12, 13, 21, 112, 1002].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th', '1,002nd'])
})
