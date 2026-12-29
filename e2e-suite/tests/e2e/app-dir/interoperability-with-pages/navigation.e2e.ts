// Ported from test/e2e/app-dir/interoperability-with-pages/navigation.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

const hasElement = (browser: Browser, selector: string) =>
  browser.evaluate((selector: string) => !!document.querySelector(selector), selector)

test.describe('navigation between pages and app dir', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/interoperability-with-pages/navigation.test.ts',
    setup: {
      dependencies: {
        '@types/react': 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('It should be able to navigate app -> pages', async ({ browser }) => {
    await openPage(browser, next, '/app')
    await expect(browser.locator('#app-page')).toHaveText('App Page')
    // Increased timeout: in dev mode, cross-router navigation triggers on-demand
    // compilation which can take longer than the default timeout.
    await browser.locator('#link-to-pages').click()
    await browser.locator('#pages-page').waitFor({ timeout: 30_000 })
    expect(await hasElement(browser, '#app-page')).toBe(false)
    await expect(browser.locator('#pages-page')).toHaveText('Pages Page')
  })

  test('It should be able to navigate pages -> app', async ({ browser }) => {
    await openPage(browser, next, '/pages')
    await expect(browser.locator('#pages-page')).toHaveText('Pages Page')
    // Increased timeout: in dev mode, cross-router navigation triggers on-demand
    // compilation which can take longer than the default timeout.
    await browser.locator('#link-to-app').click()
    await browser.locator('#app-page').waitFor({ timeout: 30_000 })
    expect(await hasElement(browser, '#pages-page')).toBe(false)
    await expect(browser.locator('#app-page')).toHaveText('App Page')
  })

  // TODO: re-enable after 404 transition bug is addressed
  if (!isNextDeploy) {
    test('It should be able to navigate pages -> app and go back an forward', async ({
      browser,
    }) => {
      await openPage(browser, next, '/pages')
      // Increased timeout: in dev mode, cross-router navigation triggers on-demand
      // compilation which can take longer than the default timeout.
      await browser.locator('#link-to-app').click()
      await browser.locator('#app-page').waitFor({ timeout: 30_000 })
      await browser.back()
      await browser.locator('#pages-page').waitFor({ timeout: 30_000 })
      expect(await hasElement(browser, '#app-page')).toBe(false)
      await expect(browser.locator('#pages-page')).toHaveText('Pages Page')
      await browser.forward()
      await browser.locator('#app-page').waitFor({ timeout: 30_000 })
      expect(await hasElement(browser, '#pages-page')).toBe(false)
      await expect(browser.locator('#app-page')).toHaveText('App Page')
    })

    test('It should be able to navigate app -> pages and go back and forward', async ({
      browser,
    }) => {
      await openPage(browser, next, '/app')
      // Increased timeout: in dev mode, cross-router navigation triggers on-demand
      // compilation which can take longer than the default timeout.
      await browser.locator('#link-to-pages').click()
      await browser.locator('#pages-page').waitFor({ timeout: 30_000 })
      await browser.back()
      await browser.locator('#app-page').waitFor({ timeout: 30_000 })
      expect(await hasElement(browser, '#pages-page')).toBe(false)
      await expect(browser.locator('#app-page')).toHaveText('App Page')
      await browser.forward()
      await browser.locator('#pages-page').waitFor({ timeout: 30_000 })
      expect(await hasElement(browser, '#app-page')).toBe(false)
      await expect(browser.locator('#pages-page')).toHaveText('Pages Page')
    })
  }
})
