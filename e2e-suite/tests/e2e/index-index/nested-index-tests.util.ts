import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { isNextDev, isTurbopack, type NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

/** `elementByCss(selector).text()`: one read of a visible element. */
export async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return (await element.textContent())!
}

export const neverHydrated =
  isNextDev &&
  !isTurbopack &&
  'pages named "index" are never hydrated in Webpack during development'

// Ported from test/e2e/nested-index-tests.ts
export function registerNestedIndexTests(next: NextApp) {
  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('should ssr page /index/project', async () => {
    const $ = await render$('/index/project')
    expect($('#page').text()).toBe('index > project')
  })

  test('should client render page /index/project', { fail: neverHydrated }, async ({ browser }) => {
    await openPage(browser, next, '/index/project')
    expect(await readText(browser, '#page')).toBe('index > project')
  })

  test('should follow link to /index/project', async ({ browser }) => {
    await openPage(browser, next, '/links')
    await browser.locator('#link6').click()
    await expect(async () => {
      expect(await readText(browser, '#page')).toBe('index > project')
    }).toPass({ timeout: 3_000 })
  })

  test('should ssr page /index/index', async () => {
    const $ = await render$('/index/index')
    expect($('#page').text()).toBe('index > index > index')
  })

  test('should client render page /index/index', { fail: neverHydrated }, async ({ browser }) => {
    await openPage(browser, next, '/index/index')
    expect(await readText(browser, '#page')).toBe('index > index > index')
  })

  test('should follow link to /index/index', async ({ browser }) => {
    await openPage(browser, next, '/links')
    await browser.locator('#link3').click()
    await expect(async () => {
      expect(await readText(browser, '#page')).toBe('index > index > index')
    }).toPass({ timeout: 3_000 })
  })

  test('should 404 on /index/index/index', async () => {
    const response = await fetch(next.url + '/index/index/index')
    expect(response.status).toBe(404)
  })

  test('should not find a link to /index/index/index', async ({ browser }) => {
    await openPage(browser, next, '/links')
    await browser.locator('#link4').click()
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText(/404/, { timeout: 3_000 })
  })
}
