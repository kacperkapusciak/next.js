// Ported from test/e2e/fallback-route-params/fallback-route-params.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Fallback Dynamic Route Params', () => {
  const next = createNextApp({
    source: 'test/e2e/fallback-route-params/fallback-route-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have correct fallback query (skeleton)', async () => {
    const response = await fetch(`${next.url}/first`)
    const $ = cheerio.load(await response.text())
    const { query } = JSON.parse($('#__NEXT_DATA__').text())
    expect(query).toEqual({})
  })

  test('should have correct fallback query (hydration)', async ({ browser }) => {
    await openPage(browser, next, '/second')
    const initialSlug = await browser.evaluate<string | null>('window.initialSlug ?? null')
    expect(initialSlug).toBeFalsy()

    await browser.locator('#query').waitFor({ timeout: 10_000 })

    const hydratedQuery = JSON.parse((await browser.locator('#query').textContent())!)
    expect(hydratedQuery).toEqual({ slug: 'second' })
  })
})
