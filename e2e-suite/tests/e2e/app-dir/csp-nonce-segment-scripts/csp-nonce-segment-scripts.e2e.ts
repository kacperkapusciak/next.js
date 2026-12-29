// Ported from test/e2e/app-dir/csp-nonce-segment-scripts/csp-nonce-segment-scripts.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

test.describe('csp-nonce-segment-scripts', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/csp-nonce-segment-scripts/csp-nonce-segment-scripts.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // The loading and template files import a client component that the page
  // also imports, so their chunk is not already loaded by a layout or by a
  // client reference, and it gets a script tag of its own.
  for (const { query, cspHeader } of [
    { query: '', cspHeader: 'content-security-policy' },
    {
      query: '?csp=report-only',
      cspHeader: 'content-security-policy-report-only',
    },
  ]) {
    test(`should add the nonce to script tags with ${cspHeader}`, async () => {
      const response = await fetch(`${next.url}/with-boundaries${query}`)
      expect(response.headers.get(cspHeader)).toContain('nonce-test-nonce')
      if (query) {
        expect(response.headers.get('content-security-policy')).toBeNull()
      }
      const $ = cheerio.load(await response.text())

      const scripts = $('script[src]')
        .toArray()
        .map((element) => ({
          src: $(element).attr('src'),
          nonce: $(element).attr('nonce'),
        }))

      expect(scripts.length).toBeGreaterThan(0)
      expect(scripts.filter((script) => script.nonce !== 'test-nonce')).toEqual([])
    })
  }

  test('should run the client code without CSP violations', async ({ browser }) => {
    await openPage(browser, next, '/with-boundaries', { recordLogs: true })

    await browser.locator('#page-only[data-hydrated="true"]').waitFor({ timeout: 10_000 })
    await browser.locator('#page-only').click()
    await expect(browser.locator('#page-only')).toHaveText('1', { timeout: 3_000 })

    if (browser.name === 'chromium') {
      const logs = await browserLogs(browser)
      const cspViolations = logs.filter((log) => log.message.includes('Content Security Policy'))
      expect(cspViolations).toEqual([])
    }
  })
})
