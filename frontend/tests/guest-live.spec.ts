import { createHash } from 'node:crypto'
import { test, expect, type Browser } from '@playwright/test'
import { qrCode } from '../lib/qr'
import { expectReadableText } from './contrast'

const origin = 'http://127.0.0.1:3011'

async function hostRoom(browser: Browser) {
  const context = await browser.newContext()
  const response = await context.request.post(`${origin}/api/auth/register`, { headers: { Origin: origin }, data: { username: `host_${Date.now()}`, password: 'movie-night-password-123' } })
  expect(response.status()).toBe(201)
  const page = await context.newPage()
  await page.goto('/movie-night')
  await page.getByRole('button', { name: 'Create room', exact: true }).click()
  await expect(page.getByLabel('Invite link', { exact: true })).toBeVisible()
  return { page, invite: await page.getByLabel('Invite link', { exact: true }).inputValue() }
}

async function guestJoins(browser: Browser, invite: string, name: string) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await page.goto(invite)
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Join as a guest' }).click()
  await expect(page.getByRole('heading', { name: 'Your taste for tonight' })).toBeVisible()
  return page
}

test('a friend joins with only a name and both pages stay in step', async ({ browser }) => {
  const { page: host, invite } = await hostRoom(browser)
  // The code on screen carries exactly the invite link.
  const drawn = await host.getByRole('img', { name: 'QR code for joining this room' }).locator('path').getAttribute('d')
  expect(drawn).toBe(qrCode(invite)!.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join(''))

  const guest = await guestJoins(browser, invite, 'Maya')
  try {
    expect(guest.url()).not.toContain('invite')
    await expect(host.getByText('Maya joined.')).toBeVisible()
    await expect(host.getByText('Maya · guest')).toBeVisible()
    await expectReadableText(host.locator('.night-live'))
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    // The seat survives a reload and opens nothing beyond this room.
    await guest.reload()
    await expect(guest.getByText('Maya · guest')).toBeVisible()
    expect((await guest.request.get(`${origin}/api/watchlist`)).status()).toBe(401)
    expect((await guest.request.get(`${origin}/api/auth/me`)).status()).toBe(401)
    await guest.goto('/movie-night')
    await guest.getByRole('button', { name: 'Return to your room' }).click()

    await guest.getByRole('checkbox', { name: 'Comedy', exact: true }).check()
    await guest.getByRole('button', { name: 'Save my preferences' }).click()
    await expect(guest.getByText('Your preferences are saved.')).toBeVisible()
    await host.getByRole('button', { name: 'Start private voting' }).click()
    await expect(guest.getByText('Voting has started.')).toBeVisible()
    const ballots = guest.getByRole('group', { name: /Vote on/ })
    await expect(ballots).toHaveCount(8)
    for (let index = 0; index < 8; index++) {
      const yes = ballots.nth(index).getByRole('button', { name: 'Yes', exact: true })
      await yes.click()
      await expect(yes).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(host.getByText('Maya finished voting.')).toBeVisible()
  } finally { await host.context().close(); await guest.context().close() }
})

test('a removed guest is told, and names cannot be shared', async ({ browser }) => {
  const { page: host, invite } = await hostRoom(browser)
  const guest = await guestJoins(browser, invite, 'Maya')
  const other = await (await browser.newContext()).newPage()
  try {
    await other.goto(invite)
    await other.getByLabel('Your name').fill('maya')
    await other.getByRole('button', { name: 'Join as a guest' }).click()
    await expect(other.getByRole('alert').filter({ hasText: 'already uses that name' })).toBeVisible()
    await host.getByRole('button', { name: 'Remove Maya from room' }).click()
    await expect(guest.getByRole('alert').filter({ hasText: 'open the invite link again' })).toBeVisible()
    await expect(guest.getByRole('heading', { name: 'Your taste for tonight' })).toHaveCount(0)
  } finally { await host.context().close(); await guest.context().close(); await other.context().close() }
})

test('a page that loses its connection says so and catches up', async ({ browser }) => {
  const { page: host, invite } = await hostRoom(browser)
  try {
    await expect(host.getByText('Live: changes appear as they happen')).toBeVisible()
    await host.route('**/version?**', route => route.abort())
    await host.reload()
    await expect(host.getByText('Reconnecting. Your saved choices are safe.')).toBeVisible()
    const guest = await guestJoins(browser, invite, 'Maya')
    await host.unroute('**/version?**')
    await expect(host.getByText('Maya · guest')).toBeVisible({ timeout: 15000 })
    await expect(host.getByText('Live: changes appear as they happen')).toBeVisible()
    await guest.context().close()
  } finally { await host.context().close() }
})

test('codes of every size keep the pattern a real scanner has read', () => {
  // Fingerprints were taken after reading each code back with the macOS barcode scanner.
  const pins: Record<number, string> = {
    40: 'dae0af9e94d27033',
    98: 'a83aedff1a4bbf13',
    130: '877fd069065546d9',
    213: '14cdb46dc7b29425',
  }
  for (const [length, pin] of Object.entries(pins)) {
    const text = 'https://films.example/movie-night#invite='.padEnd(Number(length), 'Ab3-_').slice(0, Number(length))
    expect(createHash('sha256').update(qrCode(text)!.map(row => row.map(Number).join('')).join('\n')).digest('hex').slice(0, 16)).toBe(pin)
  }
  expect(qrCode('x'.repeat(214))).toBeNull()
})
