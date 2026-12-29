// Ported from test/e2e/legacy-link-behavior-pages/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

test.describe('Link with legacyBehavior', () => {
  const next = createNextApp({
    source: 'test/e2e/legacy-link-behavior-pages/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test.describe('if the child is an <a> tag', () => {
    test('forwards the href attribute', async () => {
      const $ = await render$('/')
      const $a = $('a')

      expect($a.text()).toBe('About')
      expect($a.attr('href')).toBe('/about')
    })

    test('navigates correctly', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('a').first().click()
      await browser.locator('#about-page').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#about-page')).toHaveText('About Page')
    })
  })

  test('works if the child is a number', async ({ browser }) => {
    await openPage(browser, next, '/child-is-a-number')
    await browser.locator('a').first().click()
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('About Page')
  })

  test('works if the child is a string', async ({ browser }) => {
    await openPage(browser, next, '/child-is-a-string')
    await browser.locator('a').first().click()
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('About Page')
  })

  test('errors when calling onClick without the event', async ({ browser }) => {
    await openPage(browser, next, '/invalid-onclick')
    await expect(browser.locator('#errors')).toHaveText('0')
    await browser.locator('#custom-button').click()
    await expect(browser.locator('#errors')).toHaveText('1')
  })

  test('should show a deprecation warning', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    const logs = await browserLogs(browser)

    const errors = logs.filter(
      (log) =>
        log.source === 'error' &&
        log.message.includes(
          '`legacyBehavior` is deprecated and will be removed in a future release.'
        )
    )

    expect(errors.length).toBe(isNextDev ? 1 : 0)
  })

  test.describe('passHref', () => {
    test('forwards the href attribute', async () => {
      const $ = await render$('/passHref')
      const $a = $('a')

      expect($a.text()).toBe('About')
      expect($a.attr('href')).toBe('/about')
    })

    test('navigates correctly', async ({ browser }) => {
      await openPage(browser, next, '/passHref')
      await browser.locator('a').first().click()
      await browser.locator('h1').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('h1').first()).toHaveText('About Page')
    })
  })
})
