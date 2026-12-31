import { test, expect, type Browser, type Page } from '@playwright/test'
import { expectReadableText } from './contrast'

const origin = 'http://127.0.0.1:3011'

async function person(browser: Browser, name: string, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  const context = await browser.newContext({ baseURL: origin, reducedMotion })
  const response = await context.request.post(`${origin}/api/auth/register`, { headers: { Origin: origin }, data: { username: `${name}_${Date.now()}`, password: 'movie-night-password-123' } })
  expect(response.status()).toBe(201)
  return context.newPage()
}

async function voteYes(page: Page) {
  const ballots = page.getByRole('group', { name: /Vote on/ })
  await expect(ballots).toHaveCount(8)
  for (let index = 0; index < 8; index++) {
    const yes = ballots.nth(index).getByRole('button', { name: 'Yes', exact: true })
    await yes.click()
    await expect(yes).toHaveAttribute('aria-pressed', 'true')
  }
}

test('the host reads a mood, people check it, and the reveal explains who compromised', async ({ browser }) => {
  const host = await person(browser, 'maya'); const guest = await person(browser, 'sam', 'reduce')
  try {
    await host.goto('/movie-night')
    await host.getByRole('button', { name: 'Create room', exact: true }).click()
    const invite = await host.getByLabel('Invite link').inputValue()
    await guest.goto(invite)
    await guest.getByRole('button', { name: 'Join movie night', exact: true }).click()

    const mood = host.getByLabel('What are you in the mood for?')
    await mood.fill('surprise me')
    await host.getByRole('button', { name: 'Tell the host' }).click()
    await expect(host.getByText(/couldn’t find a genre/)).toBeVisible()
    await mood.fill('Science fiction, nothing scary, under 2 hours, on Netflix')
    await host.getByRole('button', { name: 'Tell the host' }).click()
    await expect(host.getByText(/^Got it\./)).toBeVisible()
    await expect(host.getByText(/where a film is streaming/)).toBeVisible()
    // The reading is a suggestion: visible, editable and unsaved.
    await expect(host.getByRole('checkbox', { name: 'Science Fiction', exact: true })).toBeChecked()
    await expect(host.getByLabel('Longest film')).toHaveValue('119')
    await expect(host.getByRole('button', { name: /^No Horror/ })).toBeVisible()
    await expect(host.getByText('You have unsaved preferences.')).toBeVisible()
    // No AI service is configured here, so the page must not claim to use one.
    await expect(host.getByLabel('Read my message with AI')).toHaveCount(0)

    await guest.getByLabel('Avoid a genre').selectOption('Science Fiction')
    await guest.getByRole('checkbox', { name: 'Comedy', exact: true }).check()
    await guest.getByRole('button', { name: 'Save my preferences' }).click()
    await expect(guest.getByText('Your preferences are saved.')).toBeVisible()
    await host.getByRole('button', { name: 'Start private voting' }).click()
    await expect(host.getByText('Fits you: Science Fiction').first()).toBeVisible()
    await expect(guest.getByText('Science Fiction is on your avoid list').first()).toBeVisible()
    // Smooth scrolling can still be moving the page as a click lands, so the click misses its button.
    await host.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto' })
    await voteYes(host); await voteYes(guest)
    await expect(guest.getByLabel('How well it fits each of you')).toHaveCount(0)

    const reveal = host.getByRole('button', { name: 'Reveal group matches' })
    await expect(reveal).toBeEnabled(); await reveal.click()
    await expect(host.getByLabel('How well it fits each of you').first()).toBeVisible()
    await host.getByRole('button', { name: /^Choose / }).first().click()

    await expect(host.getByRole('heading', { name: 'Tonight’s pick' })).toBeVisible()
    const fairness = host.getByLabel('How well it fits each of you')
    await expect(fairness.getByText('Great fit, 100%')).toBeVisible()
    await expect(fairness.getByText('A stretch, 0%')).toBeVisible()
    await expect(fairness.getByText(/^sam_\d+ is compromising the most/)).toBeVisible()
    await expectReadableText(fairness.getByText(/compromising/))
    const curtain = host.locator('.stage-left')
    const width = () => curtain.evaluate(element => element.getBoundingClientRect().width / element.parentElement!.clientWidth)
    await expect.poll(width).toBeLessThan(0.2)
    await host.getByRole('button', { name: 'Play the reveal again' }).click()
    await expect.poll(width).toBeLessThan(0.2)

    // Reduced motion goes straight to the open stage, and other people's limits never travel.
    await expect(guest.getByRole('heading', { name: 'Tonight’s pick' })).toBeVisible({ timeout: 15000 })
    expect(await guest.locator('.stage-left').evaluate(element => element.getAnimations().length)).toBe(0)
    const room = await guest.context().request.get(`${origin}/api/movie-nights/${new URL(guest.url()).searchParams.get('room')}`)
    const text = await room.text()
    // Match the limit as a whole number: generated names contain a timestamp that can include 119.
    expect(text).not.toContain('Horror'); expect(text).not.toMatch(/\b119\b/)
    await guest.setViewportSize({ width: 390, height: 844 })
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  } finally { await host.context().close(); await guest.context().close() }
})

test('films without artwork get a stable poster of their own', async ({ page }) => {
  await page.goto('/movies')
  const posters = page.locator('.movie-card .poster-art')
  await expect(posters.first()).toBeVisible()
  const markup = () => posters.evaluateAll(nodes => nodes.map(node => node.outerHTML))
  const first = await markup()
  expect(new Set(first).size).toBe(first.length)
  await page.reload()
  await expect(posters.first()).toBeVisible()
  expect(await markup()).toEqual(first)
  // Titles stay readable on every printed ground colour in view.
  for (const title of await page.locator('.movie-card .poster-title').all()) await expectReadableText(title)
})
