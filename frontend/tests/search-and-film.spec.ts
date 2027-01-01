import { test, expect } from '@playwright/test'

const opener = 'Search films or people — ⌘ K'

test('search forgives a typo, says so, and keeps filters in the address', async ({ page }) => {
  await page.goto('/search?q=fixtrue')
  await expect(page.getByText('Showing results for')).toContainText('fixture')
  await expect(page.locator('.result-row')).toHaveCount(20)
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByRole('combobox', { name: 'Genre', exact: true }).selectOption('Drama')
  await expect(page).toHaveURL(/genre=Drama/)
  await expect(page.getByRole('status').filter({ hasText: '60 films' })).toBeVisible()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByText('Page 2 of 3')).toBeVisible()
  await page.goBack()
  await expect(page.getByText('Page 1 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Remove Genre filter: Drama' }).click()
  await expect(page).not.toHaveURL(/genre=/)
})

test('people appear in search and arrow keys move through results', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: opener, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('link', { name: '90s crime' })).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Search movies' }).fill('jane doe')
  await expect(dialog.locator('.person-row')).toContainText('Jane Doe')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator('.person-row')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator('.suggestion-row').first()).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(dialog.getByRole('textbox', { name: 'Search movies' })).toBeFocused()
})

test('recent searches are offered again and can be cleared', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: opener, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Search movies' }).fill('Chat')
  await dialog.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page).toHaveURL(/q=Chat$/)
  await page.getByRole('button', { name: opener, exact: true }).click()
  await dialog.getByRole('button', { name: 'Clear search' }).click()
  await expect(dialog.getByRole('link', { name: 'Chat', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(dialog.getByRole('link', { name: 'Chat', exact: true })).toHaveCount(0)
})

test('a film page shows its story, cast and connections, with the plot closed', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/movies/chat-0')
  await expect(page).toHaveTitle('Chat Movie 00 (2020) · Movie Night')
  await expect(page.getByRole('link', { name: 'Ada Actor' })).toContainText('Captain Test')
  await expect(page.getByText('It was the projectionist.')).toBeHidden()
  await page.getByText('Read the plot').click()
  await expect(page.getByText('It was the projectionist.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Wikipedia' })).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Example')
  await expect(page.getByRole('heading', { name: 'Watch next' })).toBeVisible()
  expect(errors).toEqual([])
})

test('a film without extra facts leaves gaps out instead of printing placeholders', async ({ page }) => {
  await page.goto('/movies/fixture-0')
  await expect(page.getByRole('heading', { name: 'Film details' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'About the film' })).toHaveCount(0)
  await expect(page.locator('.film-record')).not.toContainText(/n\/a|not available|undefined|null/i)
})

test('search and film pages fit a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  for (const path of ['/search?q=Chat', '/movies/chat-0', '/']) {
    await page.goto(path)
    await expect(page.locator('h1')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('a film with a round budget reads the same on the server and in the browser', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/movies/chat-0')
  await expect(page.getByText('$40M', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('films without audience data can be compared', async ({ page }) => {
  await page.goto('/compare')
  await expect(page.getByText('Pick at least two films')).toBeVisible()
  const picker = page.locator('.compare-picker')
  const first = picker.getByRole('button', { name: 'Chat Movie 00', exact: true }), second = picker.getByRole('button', { name: 'Chat Movie 01', exact: true })
  await expect(second).toBeVisible()
  await page.evaluate(() => { for (const name of ['Chat Movie 00', 'Chat Movie 01']) [...document.querySelectorAll<HTMLButtonElement>('.compare-picker button')].find(button => button.textContent === name)?.click() })
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  const table = page.getByRole('region', { name: 'Film comparison' })
  await expect(table.getByRole('columnheader', { name: /Chat Movie 01/ })).toBeVisible()
  await expect(table.getByRole('row', { name: /Running time/ })).toContainText('1h 40m')
  await expect(table.getByRole('row', { name: /Budget/ })).toContainText('$40M')
  await expect(table).not.toContainText('IMDb')
})

test('discover always offers genres to open', async ({ page }) => {
  await page.goto('/discover')
  await expect(page.getByRole('heading', { name: 'There’s a world for that.' })).toBeVisible()
  await page.getByRole('link', { name: /^Drama/ }).click()
  await expect(page).toHaveURL(/genres\/Drama/)
})

test('filter menus load only when they are opened', async ({ page }) => {
  const asked: string[] = []
  page.on('request', request => { if (request.url().includes('/api/movies/browse') || request.url().includes('/api/search?')) asked.push(request.url()) })
  await page.goto('/search?q=chat')
  await expect(page.locator('.result-row').first()).toBeVisible()
  expect(asked.filter(url => url.includes('/browse'))).toEqual([])
  expect(asked.every(url => url.includes('facets=false'))).toBe(true)
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByLabel('Genre').selectOption('Horror')
  await expect(page.locator('.result-row')).toHaveCount(1)
})
