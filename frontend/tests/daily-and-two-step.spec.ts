import { createHmac } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const DAY = '2027-03-04'
const film = (id: number, title: string) => ({ id, slug: `chat-${id}`, title, release_date: '1994-06-01', status: 'released', genres: ['Drama'], directors: [], poster_url: null, backdrop_url: null, runtime: null })

async function setUpGame(page: Page) {
  const json = (body: unknown) => ({ contentType: 'application/json', body: JSON.stringify(body) })
  await page.route(/\/api\/daily-film/, route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/answer')) return route.fulfill(json(film(1, 'The Answer')))
    if (url.pathname.endsWith('/guess')) {
      const right = url.searchParams.get('movie_id') === '1'
      return route.fulfill(json({ correct: right, title: right ? 'The Answer' : 'Near Miss', released: 2001, year: 'earlier', genres: ['Drama'], people: ['Ada Actor'] }))
    }
    return route.fulfill(json({ day: DAY, number: 63, tries: 6, picture: 'https://image.tmdb.org/t/p/w780/none.jpg', focus: [0.4, 0.5], clues: ['It came out in the 1990s. Drama.', 'It is set in Paris.'], next_at: '2027-03-05T00:00:00Z' }))
  })
  await page.route(/\/api\/search\/instant/, route => route.fulfill(json({ items: [film(1, 'The Answer'), film(2, 'Near Miss')], total: 2, corrected_query: null, people: [] })))
  await page.goto('/guess')
}
const closeness = (page: Page) => page.locator('.guess-frame img').evaluate(image => Number(/scale\(([\d.]+)\)/.exec((image as HTMLElement).style.transform)?.[1]))

test('a wrong guess pulls the camera back and teaches something, and the right one reveals the film', async ({ page }) => {
  await setUpGame(page)
  const marks = page.getByRole('list', { name: /guesses used/ })
  await expect(marks).toHaveAccessibleName('0 of 6 guesses used')
  const close = await closeness(page)
  await page.getByLabel('Which film is it?').fill('near')
  await expect(page.getByRole('button', { name: /Near Miss/ })).toBeVisible()
  await page.getByLabel('Which film is it?').press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('.guess-tries')).toContainText('It came out earlier than 2001. Shared genres: drama. Ada Actor worked on both.')
  await expect(page.getByText('It came out in the 1990s. Drama.')).toBeVisible()
  await expect(page.getByText('It is set in Paris.')).toHaveCount(0)
  expect(await closeness(page)).toBeLessThan(close)

  // Progress survives a reload.
  await page.reload()
  await expect(marks).toHaveAccessibleName('1 of 6 guesses used')
  await page.getByLabel('Which film is it?').fill('answer')
  await page.getByRole('button', { name: /The Answer/ }).click()
  await expect(page.getByRole('heading', { name: 'Yes, it’s The Answer' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Read about the film' })).toHaveAttribute('href', '/movies/chat-1')
  expect(await closeness(page)).toBe(1)
  await expect(page.getByLabel('Which film is it?')).toHaveCount(0)
})

test('six skips end the day and show the film', async ({ page }) => {
  await setUpGame(page)
  for (let turn = 0; turn < 5; turn++) await page.getByRole('button', { name: 'Skip and get a clue' }).click()
  await page.getByRole('button', { name: 'Give up and see the film' }).click()
  await expect(page.getByRole('heading', { name: 'It was The Answer' })).toBeVisible()
})

test('damaged saved progress starts again instead of breaking the page', async ({ page }) => {
  await page.addInitScript(day => localStorage.setItem('movie-night-daily-film', JSON.stringify({ day, tries: [{ title: 5 }], streak: 'x' })), DAY)
  await setUpGame(page)
  await expect(page.getByRole('list', { name: '0 of 6 guesses used' })).toBeVisible()
})

test('the site can be installed like an app', async ({ page, request }) => {
  await page.goto('/')
  const address = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifest = await (await request.get(address!)).json()
  expect(manifest.display).toBe('standalone')
  for (const icon of manifest.icons) expect((await request.get(icon.src)).headers()['content-type']).toBe('image/png')
})

function codeFrom(secret: string, ahead: number) {
  const bits = [...secret].map(letter => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(letter).toString(2).padStart(5, '0')).join('')
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + ahead))
  const digest = createHmac('sha1', Buffer.from(bits.match(/.{8}/g)!.map(byte => parseInt(byte, 2)))).update(counter).digest()
  return String((digest.readUInt32BE(digest.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

test('two-step sign-in asks for a phone code, and a recovery code replaces a lost phone', async ({ page }) => {
  const username = `twostep_${Date.now()}`
  const password = 'test-password-long-123'
  await page.goto('/watchlist')
  await page.getByRole('button', { name: 'New here? Create an account' }).click()
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await page.getByRole('main').getByRole('link', { name: 'Account security', exact: true }).click()

  const panel = page.getByRole('region', { name: /Two-step sign-in/ })
  await panel.getByLabel('Your password').fill(password)
  await panel.getByRole('button', { name: 'Set up two-step sign-in' }).click()
  await expect(panel.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible()
  await panel.getByText('Can’t scan it?').click()
  const secret = (await panel.locator('.secret-code').innerText()).replace(/\s/g, '')
  await panel.getByLabel('6-digit code from the app').fill(codeFrom(secret, 0))
  await panel.getByRole('button', { name: 'Turn on', exact: true }).click()
  await expect(panel.getByRole('heading', { name: 'Two-step sign-in is on' })).toBeVisible()
  const recovery = await panel.locator('.secret-code').innerText()

  await page.getByRole('link', { name: 'Back to watchlist' }).click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByLabel('6-digit code from your authenticator app').fill(codeFrom(secret, 1))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your watchlist', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page.getByRole('link', { name: 'Forgot your password? Use a recovery code' }).click()
  await expect(page).toHaveURL(/account-security$/)
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Recovery code', { exact: true }).fill(recovery)
  await page.getByLabel('New password').fill('replacement-password-123')
  await page.getByRole('button', { name: 'Reset password', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Password reset')
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Password', { exact: true }).fill('replacement-password-123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your watchlist', exact: true })).toBeVisible()
})
