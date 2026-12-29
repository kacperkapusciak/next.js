// Ported from test/e2e/app-dir/mpa-server-action-html/mpa-server-action-html.global-not-found.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('mpa-server-action-html with global-not-found', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/mpa-server-action-html/mpa-server-action-html.global-not-found.test.ts',
    setup: {
      overrideFiles: {
        'next.config.ts': fileRef('fixtures/global-next.config.ts'),
        'app/global-not-found.tsx': fileRef('fixtures/global-not-found.tsx'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('renders a complete global not-found document after an MPA form submission', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', { disableJavaScript: true })
    const [response] = await Promise.all([
      browser.waitForResponse((response) => response.request.method === 'POST', {
        timeout: 60_000,
      }),
      browser.locator('#submit-not-found').click({ timeout: 5_000 }),
    ])
    expect(response.status).toBe(404)
    const html = await response.text()
    expect(html).toMatch(/<!doctype html>/i)
    expect(html).toMatch(/<html[\s>]/i)
    expect(html).toMatch(/<body[\s>]/i)
    expect(html.slice(-'</html>'.length)).toBe('</html>')
    const $ = cheerio.load(html)
    expect($('#global-not-found-message').text()).toBe('Global MPA action not found')
  })
})
