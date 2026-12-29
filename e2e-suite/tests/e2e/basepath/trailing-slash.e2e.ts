// Ported from test/e2e/basepath/trailing-slash.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('basePath + trailingSlash', () => {
  const basePath = '/docs'

  const next = createNextApp({
    source: 'test/e2e/basepath/trailing-slash.test.ts',
    setup: {
      nextConfig: {
        trailingSlash: true,
        basePath,
        onDemandEntries: {
          // Make sure entries are not getting disposed.
          maxInactiveAge: 1000 * 60 * 60,
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // The source picks a longer wait and a redbox check with `global.isDev`, which
  // nothing sets, so both modes run the branches below.
  test('should allow URL query strings without refresh', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello/?query=true`)
    await browser.evaluate('window.itdidnotrefresh = "hello"')
    await waitFor(1000)
    expect(await browser.evaluate('window.itdidnotrefresh')).toBe('hello')

    await expect(browser.locator('#pathname')).toHaveText('/hello')
    expect(await browser.evaluate('window.location.pathname')).toBe(`${basePath}/hello/`)
    expect(await browser.evaluate('window.location.search')).toBe('?query=true')
  })

  test('should allow URL query strings on index without refresh', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/?query=true`)
    await browser.evaluate('window.itdidnotrefresh = "hello"')
    await waitFor(1000)
    expect(await browser.evaluate('window.itdidnotrefresh')).toBe('hello')

    await expect(browser.locator('#pathname')).toHaveText('/')
    expect(await browser.evaluate('window.location.pathname')).toBe(basePath + '/')
    expect(await browser.evaluate('window.location.search')).toBe('?query=true')
  })

  test('should correctly replace state when same asPath but different url', async ({
    browser,
  }) => {
    await openPage(browser, next, `${basePath}/`)
    await browser.locator('#hello-link').click()
    await browser.locator('#something-else-link').waitFor({ timeout: 10_000 })
    await browser.locator('#something-else-link').click()
    await browser.locator('#something-else-page').waitFor({ timeout: 10_000 })
    await browser.back()
    await browser.locator('#index-page').waitFor({ timeout: 10_000 })
    await browser.forward()
    await browser.locator('#something-else-page').waitFor({ timeout: 10_000 })
  })
})
