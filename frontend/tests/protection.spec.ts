import { test, expect } from '@playwright/test'
import { groupAwards, splitAward } from '../lib/collections'

test('every page allows only its own scripts, and nothing is refused on a normal visit', async ({ page }) => {
  test.setTimeout(120_000)
  const refused: string[] = []
  page.on('console', message => { if (/content security policy/i.test(message.text())) refused.push(message.text()) })
  const values = new Set<string>()
  for (const path of ['/', '/movies', '/discover', '/explore', '/reel', '/box-office', '/search?q=film', '/watchlist', '/account-security', '/movie-night', '/about']) {
    const response = await page.goto(path)
    const policy = response!.headers()['content-security-policy']
    expect(policy, path).toContain("object-src 'none'")
    const script = policy.split('; ').find(part => part.startsWith('script-src'))!
    expect(script).not.toContain('unsafe-inline')
    values.add(/'nonce-([^']+)'/.exec(script)![1])
    await expect(page.locator('h1').first()).toBeVisible()
  }
  expect(values.size).toBe(11)
  expect(refused).toEqual([])
})

test('a script slipped into a page does not run', async ({ page }) => {
  await page.goto('/about')
  await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<img src="/missing.png" onerror="window.slipped = true">') })
  await page.evaluate(() => { const script = document.createElement('div'); script.setAttribute('onclick', 'window.slipped = true'); document.body.append(script); script.click() })
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => (window as unknown as { slipped?: boolean }).slipped)).toBeUndefined()
})

test('data answers may load nothing', async ({ request }) => {
  expect((await request.get('/api/movies/browse')).headers()['content-security-policy']).toContain("default-src 'none'")
})

test('a person can see where they are signed in and sign another browser out', async ({ page, browser }) => {
  const username = `lamp_${Date.now().toString(36)}`, password = 'seven-quiet-lanterns', origin = 'http://127.0.0.1:3011'
  const joined = await page.request.post('/api/auth/register', { data: { username, password }, headers: { origin } })
  expect(joined.status(), await joined.text()).toBe(201)
  const phone = await browser.newContext({ baseURL: origin, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile Safari/604.1' })
  expect((await phone.request.post('/api/auth/login', { data: { username, password }, headers: { origin } })).status()).toBe(200)
  await page.goto('/account-security')
  const list = page.getByRole('region', { name: 'Where you’re signed in' })
  await expect(list.getByText('This browser')).toBeVisible()
  await list.getByRole('button', { name: 'Sign out Safari on iPhone' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  expect((await phone.request.get('/api/auth/me')).status()).toBe(401)
  await page.getByLabel('Password for account changes').fill(password)
  await page.getByLabel('New password', { exact: true }).fill('password12345')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('That password is too easy to guess.')).toBeVisible()
  await page.getByLabel('New password', { exact: true }).fill('nine-loud-umbrellas')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Password changed.')).toBeVisible()
  await expect(list.getByText('This browser')).toBeVisible()
  await phone.close()
})

test('a collection sorts, leads onward and explains an empty one', async ({ page }) => {
  const film = (id: number) => ({ id, tmdb_id: id, slug: `thread-${id}`, title: `Thread Film ${id}`, release_date: '1999-05-01', status: 'released', poster_url: null, backdrop_url: null, genres: ['Drama'], tmdb_popularity: 1, studios: [], streaming_on: [], directors: [], cast: [], field_sources: {}, warnings: [] })
  const asked: string[] = []
  await page.route('**/api/collections/**', route => {
    const url = new URL(route.request().url())
    asked.push(url.searchParams.get('sort') ?? '')
    if (url.searchParams.get('name') === 'nothing') return route.fulfill({ status: 404, json: { detail: 'none' } })
    return route.fulfill({ json: { kind: 'theme', name: 'time travel', film_count: 3, first_year: 1985, last_year: 2020, page: 1, total_pages: 1, films: [film(1), film(2), film(3)], related: [{ kind: 'set-in', name: 'Washington, D.C.', film_count: 2 }], directors: [{ name: 'Dee Rector', film_count: 2 }] } })
  })
  await page.goto('/explore/theme/time%20travel')
  await expect(page.getByRole('heading', { level: 1, name: 'Time travel' })).toBeVisible()
  await expect(page.getByText('3 films in the library, 1985 to 2020.')).toBeVisible()
  await page.getByRole('button', { name: 'Newest' }).click()
  await expect.poll(() => asked).toContain('newest')
  await expect(page.getByRole('link', { name: /Set in Washington, D\.C\./ })).toHaveAttribute('href', '/explore/set-in/Washington%2C%20D.C.')
  await expect(page.getByRole('link', { name: /Dee Rector/ })).toBeVisible()
  await page.goto('/explore/theme/nothing')
  await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible()
  expect((await page.goto('/explore/secrets/x'))!.status()).toBe(404)
})

test('awards are grouped by who gave them', () => {
  expect(splitAward('Academy Award for Best Picture')).toEqual({ body: 'Academy Awards', prize: 'Best Picture' })
  expect(groupAwards(['National Board of Review: Top Ten Films', 'National Board of Review Award for Best Film', 'Palme d’Or', 'Academy Award for Best Sound']).map(group => [group.body, group.prizes.length]))
    .toEqual([['Academy Awards', 1], ['National Board of Review', 2], ['Other prizes', 1]])
})
