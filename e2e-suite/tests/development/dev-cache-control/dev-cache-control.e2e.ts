// Ported from test/development/dev-cache-control/dev-cache-control.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import cheerio from 'cheerio'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { livePage } from '../../../support/live-page.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('dev Cache-Control', () => {
  const next = createNextApp({
    source: 'test/development/dev-cache-control/dev-cache-control.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('sends no-store for an app router document', async () => {
    const res = await fetch(next.url + '/')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  test('sends no-store for a pages router document', async () => {
    const res = await fetch(next.url + '/pages-route')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  test('keeps serving static assets from the browser cache', async ({ browser }) => {
    await openPage(browser, next, '/')
    const assetStatusCodes: number[] = []

    livePage().on('response', (response) => {
      const url = new URL(response.url())

      // The webpack dev bundler adds a `v` query to some of its own chunks to
      // bust the browser cache on every page load. Those are never cache hits
      // by design.
      if (url.pathname.startsWith('/_next/static/') && !url.searchParams.has('v')) {
        assetStatusCodes.push(response.status())
      }
    })

    // Only the responses of the second page load are of interest.
    assetStatusCodes.length = 0
    await browser.reload()

    await expect.poll(() => assetStatusCodes.length, { timeout: 3_000 }).toBeGreaterThan(0)

    // The dev server answers the revalidation of an unchanged asset with 304,
    // so the browser reuses the body from its cache instead of downloading it
    // again. `no-store` would force a full download on every page load.
    expect([...new Set(assetStatusCodes)]).toEqual([304])
  })

  // Runs last because it edits a file that the other test cases rely on.
  test('serves an edited page after a back navigation', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#value').first()).toHaveText('Value A')

    // A plain anchor triggers a document navigation, so the browser can keep
    // the page it navigates away from in its HTTP cache.
    await browser.locator('#to-about').first().click()
    await browser.locator('#about').first().waitFor()

    const valueFile = join(next.testDir, 'app/value.ts')
    const value = await readFile(valueFile, 'utf8')
    await writeFile(valueFile, value.replace('Value A', 'Value B'))

    // The dev server must serve the edited value before going back, so that a
    // stale page can only come from the browser.
    await expect(async () => {
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())
      expect($('#value').text()).toBe('Value B')
    }).toPass({ timeout: 3_000 })

    await browser.back()

    await browser.locator('#value').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#value').first()).toHaveText('Value B', { timeout: 3_000 })
  })
})
