// Ported from test/e2e/app-dir/flight-native-chunks/flight-native-chunks.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, browserLogs } from '../../../../support/open.ts'
import { innerText } from '../../../../support/page.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { expectedBytes, expectedText } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/flight-native-chunks/data.ts')
>('test/e2e/app-dir/flight-native-chunks/data.ts')

test.describe('Flight native chunks', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/flight-native-chunks/flight-native-chunks.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + pathname, init)).text())

  test('preserves Flight text, binary slices and promise values during SSR', async () => {
    const $ = await render$('/')
    expect($('#text').text()).toBe(expectedText)
    expect($('#bytes').text()).toBe(expectedBytes)
    expect($('#last-code-unit').text()).toBe('65533')
    expect($('#later-code-unit').text()).toBe('65533')
  })

  test('sends the same text on the RSC response', async () => {
    const res = await fetch(next.url + '/', { headers: { RSC: '1' } })
    expect(res.headers.get('content-type')).toBe('text/x-component')
    expect(await res.text()).toContain(expectedText)
  })

  test('hydrates the same values without executing embedded script text', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await browser.locator('#text').first().waitFor({ timeout: 5_000 })
    expect(await innerText(browser, '#text')).toBe(expectedText)
    await expect(browser.locator('#bytes').first()).toHaveText(expectedBytes)
    await expect(browser.locator('#last-code-unit').first()).toHaveText('65533')
    await expect(browser.locator('#later-code-unit').first()).toHaveText('65533')
    expect(await browser.evaluate('window.__flightInjected || null')).toBeNull()
    await browser.locator('button').first().click()
    await browser.locator('button').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('button').first()).toHaveText('1', { timeout: 3_000 })
    // A hydration mismatch between the SSR text and the inline Flight data
    // would be reported here.
    const logs = await browserLogs(browser)
    expect(logs.filter((log) => log.source === 'error')).toEqual([])
  })
})
