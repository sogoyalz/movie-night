import AxeBuilder from '@axe-core/playwright'
import { test, expect } from '@playwright/test'

const PAGES = ['/', '/movies', '/movies/chat-0', '/discover', '/upcoming', '/reel', '/explore', '/guess', '/cinematography', '/box-office', '/search?q=film', '/recommendations', '/movie-night', '/compare?ids=1,2', '/watchlist', '/history', '/account-security', '/about', '/privacy', '/terms', '/no-such-page']

for (const [name, viewport] of [['a computer', { width: 1280, height: 800 }], ['a phone', { width: 390, height: 844 }]] as const) {
  test(`no page has a known accessibility fault on ${name}`, async ({ browser }) => {
    test.setTimeout(150_000)
    // Reduced motion shows every section at once, so colours are measured at rest.
    const context = await browser.newContext({ baseURL: 'http://127.0.0.1:3011', viewport, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const faults: string[] = []
    for (const path of PAGES) {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      for (const fault of violations) faults.push(`${path} ${fault.id}: ${fault.nodes.slice(0, 3).map(node => node.target.join(' ')).join(' | ')}`)
    }
    expect(faults).toEqual([])
    await context.close()
  })
}

test('search engines get the film list, and personal pages stay unlisted', async ({ page, request }) => {
  const robots = await (await request.get('/robots.txt')).text()
  expect(robots).toContain('Disallow: /api/auth/')
  expect(robots).toMatch(/Sitemap: https:.*\/sitemap\.xml/)
  const map = await request.get('/sitemap.xml')
  expect(map.status()).toBe(200)
  expect(await map.text()).toContain('/movies/chat-0</loc>')
  for (const path of ['/watchlist', '/account-security', '/history', '/search?q=film']) {
    await page.goto(path)
    await expect(page.locator('meta[name="robots"]').first(), path).toHaveAttribute('content', /noindex/)
  }
  await page.goto('/movies/chat-0')
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/movies\/chat-0$/)
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', /icon\.svg/)
})

test('an unknown film answers "not found", for people and for machines', async ({ page }) => {
  expect((await page.goto('/movies/unknown-title'))!.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Movie not found', exact: true })).toBeVisible()
})
