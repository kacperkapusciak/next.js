import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { expectBlockingMetadata } from './stream-until-fallback.util.ts'

// Ports `test/e2e/app-dir/metadata-streaming-cache-components-custom-bots-test-utils.ts`.

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

/** The repo's `assertNoConsoleErrors()`. */
async function assertNoConsoleErrors(browser: Browser) {
  const logs = await browserLogs(browser)
  const warningsAndErrors = logs.filter(
    (log) =>
      log.source === 'warning' ||
      (log.source === 'error' &&
        // These are expected when we visit 404 pages.
        !log.message.startsWith(
          'Failed to load resource: the server responded with a status of 404'
        ))
  )

  expect(warningsAndErrors).toEqual([])
}

export function runCustomBotTests(source: string, parallelRouteMetadata: boolean) {
  const next = createNextApp({
    source,
    setup: {
      overrideFiles: {
        'next.config.js': `
        module.exports = {
          cacheComponents: true,
          htmlLimitedBots: /MyBot/i,
          experimental: {
            parallelRouteMetadata: ${parallelRouteMetadata},
          },
        }
      `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should serve a fully dynamic render with blocking metadata to a configured HTML-limited bot', async () => {
    const res = await fetch(next.url + '/partial', {
      headers: {
        'user-agent': 'MyBot',
      },
    })

    expect(res.status).toBe(200)
    // The deployment proxy consumes this internal header.
    if (!isNextDeploy) {
      expect(res.headers.get('x-nextjs-postponed')).toBeNull()
    }

    const $ = cheerio.load(await res.text())
    expect($('head title').text()).toBe('dynamic title')
    expect($('body title').length).toBe(0)
    expect($('#dynamic-content').text()).toBe('dynamic content')
    expect($('#dynamic-fallback').length).toBe(0)
  })

  test('should block metadata for a configured bot within a full user agent', async () => {
    const res = await fetch(next.url + '/partial', {
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; MyBot; +https://example.com/bot)',
      },
    })

    expect(res.status).toBe(200)

    const $ = cheerio.load(await res.text())
    expect($('head title').text()).toBe('dynamic title')
    expect($('body title').length).toBe(0)
  })

  test('should serve the PPR shell with streamed metadata to regular user agents', async () => {
    const res = await fetch(next.url + '/partial')

    expect(res.status).toBe(200)
    // The deployment proxy consumes this internal header.
    if (!isNextDeploy) {
      expect(res.headers.get('x-nextjs-postponed')).toBe('1')
    }

    const $ = cheerio.load(await res.text())
    expect($('body title').text()).toBe('dynamic title')
    expect($('#dynamic-content').text()).toBe('dynamic content')
  })

  test('should hydrate blocking metadata without errors', async ({ browser }) => {
    await openPage(browser, next, '/partial', {
      userAgent: 'MyBot',
      pushErrorAsConsoleLog: true,
    })

    const title = browser.locator('head title').first()
    await title.waitFor({ state: 'attached', timeout: 10_000 })
    await expect(title).toHaveText('dynamic title')
    await assertNoConsoleErrors(browser)
  })

  test('should continue streaming the body after blocking metadata for a configured HTML-limited bot', async () => {
    await expectBlockingMetadata(next.url, 'MyBot')
  })

  test('should use the PPR shell for a default HTML-limited bot excluded by the custom pattern', async () => {
    const res = await fetch(next.url + '/partial?stream=delay', {
      headers: {
        'user-agent': 'Discordbot',
      },
    })

    expect(res.status).toBe(200)
    if (!isNextDeploy) {
      expect(res.headers.get('x-nextjs-postponed')).toBe('1')
    }

    const $ = cheerio.load(await res.text())
    expect($('head title').length).toBe(0)
    expect($('body title').text()).toBe('dynamic title')
    expect($('#dynamic-content').text()).toBe('dynamic content')
  })

  test('should use the PPR shell with streamed metadata for a DOM-capable bot', async () => {
    const res = await fetch(next.url + '/partial?stream=delay', {
      headers: {
        'user-agent': 'Googlebot',
      },
    })

    expect(res.status).toBe(200)
    if (!isNextDeploy) {
      expect(res.headers.get('x-nextjs-postponed')).toBe('1')
    }

    const $ = cheerio.load(await res.text())
    expect($('head title').length).toBe(0)
    expect($('body title').text()).toBe('dynamic title')
    expect($('#dynamic-content').text()).toBe('dynamic content')
  })
}
