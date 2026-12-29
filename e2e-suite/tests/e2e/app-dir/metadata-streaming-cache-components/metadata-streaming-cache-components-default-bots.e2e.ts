// Ported from test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-default-bots.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { expectBlockingMetadata } from './stream-until-fallback.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isVercel = !forceGate('vercel')

function countSubstring(str: string, substr: string): number {
  return str.split(substr).length - 1
}

function expectOptionalCatchallParams(html: string) {
  expect(html).not.toContain('%%drp:')

  const $ = cheerio.load(html)
  expect($('#params').text()).toBe(
    JSON.stringify({
      locale: 'en',
      filterSlugs: null,
      mappedSlugs: [],
    })
  )
}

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

async function expectTitle(browser: Browser, selector: string, title: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ state: 'attached', timeout: 10_000 })
  await expect(element).toHaveText(title)
}

test.describe(
  'metadata streaming with Cache Components and the default bot list',
  { skip: isNextDev && 'the source skips dev' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-default-bots.test.ts',
      setup: {
        overrideFiles: {
          'next.config.js': `
          module.exports = (phase, { defaultConfig }) => {
            if (defaultConfig.adapterPath) {
              const adapterModule = require(defaultConfig.adapterPath)
              const adapter = adapterModule.default ?? adapterModule
              const getCapabilities = adapter.getCapabilities
              const logCapabilities = (capabilities) => {
                console.log(
                  'HTML_LIMITED_BOT_PRERENDERS_CAPABILITY: ' +
                    (capabilities?.supportsHtmlLimitedBotPrerenders === true)
                )
              }
              if (typeof getCapabilities === 'function') {
                adapter.getCapabilities = (context) => {
                  const capabilities = getCapabilities.call(adapter, context)
                  logCapabilities(capabilities)
                  return capabilities
                }
              } else {
                logCapabilities()
              }
            }
            return { cacheComponents: true }
          }
        `,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render$ = async (path: string) =>
      cheerio.load(await (await fetch(next.url + path)).text())

    async function supportsHtmlLimitedBotPrerenders() {
      const cliOutput = await next.get<string>('cliOutput')
      const declarations = [
        ...cliOutput.matchAll(/HTML_LIMITED_BOT_PRERENDERS_CAPABILITY: (true|false)/g),
      ]
      const capability = declarations.at(-1)?.[1]
      if (process.env.NEXT_ENABLE_ADAPTER === '1') {
        expect(capability).toBeDefined()
      }
      return capability === 'true'
    }

    test.describe('bot cache policy', () => {
      test.each([
        ['/fully-static', 'fully static'],
        ['/dynamic-page/partial', 'dynamic-page - partial'],
      ])('serves complete metadata to bots for %s', async (pathname, title) => {
        const warmResponse = await fetch(next.url + pathname, {
          headers: { 'user-agent': 'Mozilla/5.0' },
        })
        expect(warmResponse.status).toBe(200)
        await warmResponse.text()

        const response = await fetch(next.url + pathname, {
          headers: { 'user-agent': 'Discordbot' },
        })
        expect(response.status).toBe(200)
        expect(response.headers.get('x-next-prelude-metadata')).toBeNull()
        const $ = cheerio.load(await response.text())
        expect($('head title').text()).toBe(title)
        expect($('body title').length).toBe(0)

        if (isVercel) {
          expect(response.headers.get('x-vercel-cache')).toBe(
            (await supportsHtmlLimitedBotPrerenders()) ? 'HIT' : 'BYPASS'
          )
        }
      })

      test('bypasses a recovery shell whose metadata is absent from the head', async () => {
        const pathname = '/metadata-recovery/not-found'
        const warm = await fetch(next.url + pathname, {
          headers: { 'user-agent': 'Mozilla/5.0' },
        })
        expect(warm.status).toBe(404)
        expect(warm.headers.get('x-next-prelude-metadata')).toBe('0')
        const shell = cheerio.load(await warm.text())
        expect(shell('head title').text()).not.toBe('recovery metadata title')

        for (const userAgent of ['Discordbot', 'discordbot']) {
          const response = await fetch(next.url + pathname, {
            headers: { 'user-agent': userAgent },
          })
          expect(response.status).toBe(404)
          const $ = cheerio.load(await response.text())
          expect($('head title').text()).toBe('recovery metadata title')
          expect($('head meta[name="description"]').attr('content')).toBe(
            'metadata from the recovery boundary'
          )
          expect($('body title').length).toBe(0)
          if (isVercel) {
            expect(response.headers.get('x-vercel-cache')).toBe('BYPASS')
          }
        }
      })

      test('bypasses deferred metadata for bots and preserves the cached shell', async () => {
        const pathname = '/dynamic-metadata/partial'
        const warmResponse = await fetch(next.url + pathname, {
          headers: { 'user-agent': 'Mozilla/5.0' },
        })
        expect(warmResponse.status).toBe(200)
        await warmResponse.text()

        for (const userAgent of ['Discordbot', 'discordbot']) {
          const response = await fetch(next.url + pathname, {
            headers: { 'user-agent': userAgent },
          })
          expect(response.status).toBe(200)
          expect(response.headers.get('x-next-prelude-metadata')).toBeNull()
          const $ = cheerio.load(await response.text())
          expect($('head title').text()).toBe('dynamic-metadata - partial')
          expect($('body title').length).toBe(0)
          if (isVercel) {
            expect(response.headers.get('x-vercel-cache')).toBe('BYPASS')
          }
        }

        const response = await fetch(next.url + pathname, {
          headers: { 'user-agent': 'Mozilla/5.0' },
        })
        expect(response.status).toBe(200)
        expect(response.headers.get('x-next-prelude-metadata')).toBe('0')
        const $ = cheerio.load(await response.text())
        expect($('head title').length).toBe(0)
        expect($('body title').text()).toBe('dynamic-metadata - partial')
        if (isVercel) {
          expect(response.headers.get('x-vercel-cache')).toBe('HIT')
        }
      })
    })

    test('should serve the PPR shell to regular user agents', async () => {
      const res = await fetch(next.url + '/partial')

      expect(res.status).toBe(200)
      if (!isNextDeploy) {
        expect(res.headers.get('x-nextjs-postponed')).toBe('1')
      }

      const $ = cheerio.load(await res.text())
      expect($('body title').text()).toBe('dynamic title')
      expect($('#dynamic-content').text()).toBe('dynamic content')
    })

    test('should block metadata for googleweblight within a full user agent', async () => {
      const res = await fetch(next.url + '/partial', {
        headers: {
          'user-agent':
            'Mozilla/5.0 (Linux; Android 4.2.1; en-us; Nexus 5 Build/JOP40D) AppleWebKit/535.19 (KHTML, like Gecko; googleweblight) Chrome/38.0.1025.166 Mobile Safari/535.19',
        },
      })

      expect(res.status).toBe(200)

      const $ = cheerio.load(await res.text())
      expect($('head title').text()).toBe('dynamic title')
      expect($('body title').length).toBe(0)
    })

    test('should block metadata while continuing to stream the body for a default HTML-limited bot', async () => {
      await expectBlockingMetadata(next.url, 'Discordbot')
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

    test('should not expose fallback placeholders for an omitted optional catch-all during a bot bypass', async () => {
      const response = await fetch(next.url + '/en', {
        headers: {
          'user-agent': 'Twitterbot',
        },
      })

      expect(response.status).toBe(200)
      expectOptionalCatchallParams(await response.text())
    })

    test('should not expose fallback placeholders during a draft mode bypass', async () => {
      const draftResponse = await fetch(next.url + '/api/draft/enable')
      const cookie = draftResponse.headers.get('set-cookie')?.split(';', 1)[0]
      expect(cookie).toBeTruthy()

      const response = await fetch(next.url + '/en', {
        headers: {
          cookie: cookie!,
        },
      })

      expect(response.status).toBe(200)
      expectOptionalCatchallParams(await response.text())
    })

    test('should not expose fallback placeholders during a Next-Action request bypass', async ({
      browser,
    }) => {
      await openPage(browser, next, '/en', {
        pushErrorAsConsoleLog: true,
      })

      await browser.locator('#submit-action').click({ timeout: 5_000 })

      await browser.locator('#action-result').waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(await browser.locator('#action-result').textContent()).toBe('submitted')
        expect(await browser.locator('#params').textContent()).toBe(
          JSON.stringify({
            locale: 'en',
            filterSlugs: null,
            mappedSlugs: [],
          })
        )
      }).toPass({ timeout: 3_000 })

      await assertNoConsoleErrors(browser)
    })

    test.describe('Cache Components metadata streaming', () => {
      test('should generate metadata in head when page is fully static', async ({ browser }) => {
        const response = await fetch(next.url + '/fully-static')
        expect(response.headers.get('x-next-prelude-metadata')).toBeNull()
        const $ = cheerio.load(await response.text())
        expect($('head title').text()).toBe('fully static')
        expect(countSubstring($.html(), '<title>')).toBe(1)

        await openPage(browser, next, '/fully-static', {
          pushErrorAsConsoleLog: true,
        })
        await expectTitle(browser, 'head title', 'fully static')
        await assertNoConsoleErrors(browser)
      })

      test('should insert static metadata in head when page content is dynamic', async ({
        browser,
      }) => {
        const $ = await render$('/dynamic-page')
        expect($('head title').text()).toBe('dynamic page')
        expect(countSubstring($.html(), '<title>')).toBe(1)

        await openPage(browser, next, '/dynamic-page', {
          pushErrorAsConsoleLog: true,
        })
        await expectTitle(browser, 'head title', 'dynamic page')
        await assertNoConsoleErrors(browser)
      })

      test('should insert dynamic metadata in body when page is fully dynamic', async ({
        browser,
      }) => {
        const $ = await render$('/fully-dynamic')
        expect($('body title').text()).toBe('fully dynamic')
        expect(countSubstring($.html(), '<title>')).toBe(1)

        await openPage(browser, next, '/fully-dynamic', {
          pushErrorAsConsoleLog: true,
        })
        await expectTitle(browser, 'body title', 'fully dynamic')
        await assertNoConsoleErrors(browser)
      })

      test('should insert dynamic metadata in body under a layout Suspense boundary', async ({
        browser,
      }) => {
        const response = await fetch(next.url + '/dynamic-metadata/partial')
        expect(response.headers.get('x-next-prelude-metadata')).toBe('0')
        const $ = cheerio.load(await response.text())
        expect($('body title').text()).toBe('dynamic-metadata - partial')
        expect(countSubstring($.html(), '<title>')).toBe(1)

        await openPage(browser, next, '/dynamic-metadata/partial', {
          pushErrorAsConsoleLog: true,
        })
        await expectTitle(browser, 'body title', 'dynamic-metadata - partial')
        await assertNoConsoleErrors(browser)
      })

      test('should insert static metadata in head when dynamic page content is under a layout Suspense boundary', async ({
        browser,
      }) => {
        const response = await fetch(next.url + '/dynamic-page/partial')
        expect(response.headers.get('x-next-prelude-metadata')).toBeNull()
        const $ = cheerio.load(await response.text())
        expect($('head title').text()).toBe('dynamic-page - partial')
        expect(countSubstring($.html(), '<title>')).toBe(1)

        await openPage(browser, next, '/dynamic-page/partial', {
          pushErrorAsConsoleLog: true,
        })
        await expectTitle(browser, 'head title', 'dynamic-page - partial')
        await assertNoConsoleErrors(browser)
      })

      test('omits the metadata marker for an empty shell with deferred metadata', async () => {
        const response = await fetch(next.url + '/dynamic-metadata/empty')
        expect(response.headers.get('x-next-prelude-metadata')).toBeNull()
        const $ = cheerio.load(await response.text())
        expect($('title').text()).toBe('dynamic-metadata - empty')
        expect($('#empty-shell-content').text()).toBe('empty shell content')
      })

      test('should not yield hydration errors after revalidation', async ({ browser }) => {
        await openPage(browser, next, '/partially-static', {
          pushErrorAsConsoleLog: true,
        })

        const date = browser.locator('#date')
        await date.waitFor({ timeout: 5_000 })
        const initialDate = await date.textContent()

        await expect(async () => {
          await browser.reload()
          await date.waitFor({ timeout: 5_000 })
          expect(await date.textContent()).not.toBe(initialDate)
        }).toPass({ timeout: 3_000, intervals: [500] })

        await assertNoConsoleErrors(browser)
      })
    })
  }
)
