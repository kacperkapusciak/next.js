// Ported from test/e2e/index-index/index-index.test.ts
// Sandbox: webpack
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack, type NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return (await element.textContent())!
}

const neverHydrated =
  isNextDev &&
  !isTurbopack &&
  'pages named "index" are never hydrated in Webpack during development'

// Ported from test/e2e/nested-index-tests.ts
function registerNestedIndexTests(next: NextApp) {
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

test.describe('nested index.js', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/index-index/index-index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('should ssr page /', async () => {
    const $ = await render$('/')
    expect($('#page').text()).toBe('index')
  })

  test('should client render page /', async ({ browser }) => {
    await openPage(browser, next, '/')
    expect(await readText(browser, '#page')).toBe('index')
  })

  test('should follow link to /', async ({ browser }) => {
    await openPage(browser, next, '/links')
    await browser.locator('#link1').click()
    await expect(async () => {
      expect(await readText(browser, '#page')).toBe('index')
    }).toPass({ timeout: 3_000 })
  })

  test('should ssr page /index', async () => {
    const $ = await render$('/index')
    expect($('#page').text()).toBe('index > index')
  })

  test('should client render page /index', { fail: neverHydrated }, async ({ browser }) => {
    await openPage(browser, next, '/index')
    expect(await readText(browser, '#page')).toBe('index > index')
  })

  test('should follow link to /index', async ({ browser }) => {
    await openPage(browser, next, '/links')
    await browser.locator('#link2').click()
    await expect(async () => {
      expect(await readText(browser, '#page')).toBe('index > index')
    }).toPass({ timeout: 3_000 })
  })

  test('should ssr page /index/user', async () => {
    const $ = await render$('/index/user')
    expect($('#page').text()).toBe('index > user')
  })

  test('should client render page /index/user', { fail: neverHydrated }, async ({ browser }) => {
    await openPage(browser, next, '/index/user')
    expect(await readText(browser, '#page')).toBe('index > user')
  })

  test('should follow link to /index/user', async ({ browser }) => {
    await openPage(browser, next, '/links')
    await browser.locator('#link5').click()
    await expect(async () => {
      expect(await readText(browser, '#page')).toBe('index > user')
    }).toPass({ timeout: 3_000 })
  })

  // Split the four expected hydration timeouts evenly in non-Turbopack dev.
  if (!isNextDev || isTurbopack) {
    registerNestedIndexTests(next)
  }
})
