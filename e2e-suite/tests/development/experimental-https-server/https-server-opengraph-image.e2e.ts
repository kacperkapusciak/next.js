// Ported from test/development/experimental-https-server/https-server-opengraph-image.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('experimental-https-server OpenGraph image', () => {
  const next = createNextApp({
    source: 'test/development/experimental-https-server/https-server-opengraph-image.test.ts',
    setup: {
      startCommand: 'pnpm next dev --experimental-https',
      skipStart: !process.env.NEXT_TEST_CI,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!process.env.NEXT_TEST_CI) {
    console.warn('only runs on CI as it requires administrator privileges')
    test('only runs on CI as it requires administrator privileges', () => {})
    return
  }

  test('should generate https:// URLs for OpenGraph images when experimental HTTPS is enabled', async ({
    browser,
  }) => {
    expect(next.url).toContain('https://')
    await openPage(browser, next, '/1', {
      ignoreHTTPSErrors: true,
    })
    const html = await browser.evaluate<string>('document.documentElement.innerHTML')
    expect(html).toContain('Hello from App')
    expect(html).toMatch(/<meta property="og:image" content="https:\/\//)
    expect(html).toMatch(/<meta name="twitter:image" content="https:\/\//)
  })
})
