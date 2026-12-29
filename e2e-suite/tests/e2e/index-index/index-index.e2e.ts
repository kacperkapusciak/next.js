// Ported from test/e2e/index-index/index-index.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { neverHydrated, readText, registerNestedIndexTests } from './nested-index-tests.util.ts'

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
