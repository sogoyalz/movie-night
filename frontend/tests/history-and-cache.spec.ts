import { test, expect } from '@playwright/test'
import { isPublicCatalog, isStorable } from '../lib/catalog-cache'

test('opened films appear in history, on the home page, and can be removed', async ({ page }) => {
  await page.goto('/history')
  await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible()
  for (const slug of ['fixture-0', 'fixture-1', 'fixture-0']) {
    await page.goto(`/movies/${slug}`)
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('movie-night-viewed-films') || '[]')[0]?.slug)).toBe(slug)
  }
  await page.goto('/history')
  const today = page.getByRole('region', { name: 'Today' })
  await expect(today.locator('h3')).toHaveText(['Fixture Movie 00', 'Fixture Movie 01'])
  await today.getByRole('button', { name: 'Remove Fixture Movie 00 from history' }).click()
  await expect(today.locator('h3')).toHaveText(['Fixture Movie 01'])
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Back to a film you opened' })).toBeVisible()
  await page.getByRole('link', { name: 'See your history' }).click()
  await page.getByRole('button', { name: 'Clear viewed films' }).click()
  await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible()
})

test('history groups films by calendar day and survives damaged storage', async ({ page }) => {
  await page.goto('/about')
  await page.evaluate(() => {
    const film = (id: number, viewed_at: number) => ({ id, slug: `film-${id}`, title: `Film ${id}`, release_date: '2001-01-01', status: 'released', poster_url: null, backdrop_url: null, genres: ['Drama'], runtime: null, rotten_tomatoes: null, imdb_rating: null, viewed_at })
    const noon = new Date(); noon.setHours(12, 0, 0, 0)
    const ago = (days: number) => noon.getTime() - days * 86_400_000
    localStorage.setItem('movie-night-viewed-films', JSON.stringify([film(1, Date.now()), film(2, ago(1)), film(3, ago(3)), film(4, ago(30)), { id: 'broken' }, null]))
  })
  await page.goto('/history')
  for (const [name, title] of [['Today', 'Film 1'], ['Yesterday', 'Film 2'], ['Earlier this week', 'Film 3'], ['Before that', 'Film 4']]) await expect(page.getByRole('region', { name, exact: true }).locator('h3')).toHaveText([title])
  await page.evaluate(() => localStorage.setItem('movie-night-viewed-films', '{not json'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible()
})

test('library answers can be shared between visitors and carry no cookies', async ({ request }) => {
  for (const path of ['/api/movies/browse?status=released', '/api/movies/slug/fixture-0', '/api/search?q=fixture', '/api/search/dashboard']) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    expect(response.headers()['cache-control'], path).toBe('public, max-age=60')
    expect(response.headers()['vercel-cdn-cache-control'], path).toContain('stale-while-revalidate')
    expect(response.headers()['set-cookie'], path).toBeUndefined()
  }
})

test('private answers and failures are never shared', async ({ request }) => {
  for (const path of ['/api/auth/me', '/api/watchlist', '/api/admin/jobs', '/api/movies/slug/no-such-film', '/api/search']) {
    const response = await request.get(path)
    expect(response.headers()['cache-control'], path).toContain('no-store')
    expect(response.headers()['vercel-cdn-cache-control'], path).toBeUndefined()
  }
})

test('only known library paths count as public', () => {
  for (const path of ['movies', 'movies/12', 'movies/12/related', 'search/instant', 'ai/movie/3']) expect(isPublicCatalog(path), path).toBe(true)
  for (const path of ['auth/session', 'watchlist', 'movie-nights/ABC', 'admin/jobs', 'account/export', 'movies/slug/a/b', 'movies-private', 'recommendations', 'assistant']) expect(isPublicCatalog(path), path).toBe(false)
  expect(isStorable('movies/browse', new URLSearchParams('status=future&page=2'))).toBe(true)
  expect(isStorable('search', new URLSearchParams('q=anything'))).toBe(false)
})

test('history is reachable from the phone menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/about')
  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'History' }).click()
  await expect(page).toHaveURL('/history')
})
