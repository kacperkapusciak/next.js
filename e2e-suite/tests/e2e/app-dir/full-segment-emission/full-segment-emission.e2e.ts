// Ported from test/e2e/app-dir/full-segment-emission/full-segment-emission.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { readFileSync } from 'node:fs'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { gate, forceGateLazy, forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage, browserLogs } from '../../../../support/open.ts'

// `assertNoConsoleErrors()`, for pages opened with `recordLogs`.
async function assertNoConsoleErrors(browser: Browser) {
  const logs = await browserLogs(browser)
  const warningsAndErrors = logs.filter(
    ({ source, message }) =>
      source === 'warning' ||
      (source === 'error' &&
        // These are expected when we visit 404 pages.
        !message.startsWith('Failed to load resource: the server responded with a status of 404'))
  )
  expect(warningsAndErrors).toEqual([])
}

const nextConfig = readFileSync(
  new URL('../../../../../test/e2e/app-dir/full-segment-emission/next.config.ts', import.meta.url),
  'utf8'
)

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

for (const testingApi of [false, true]) {
  test.describe(`full-segment-emission testing API ${testingApi}`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/full-segment-emission/full-segment-emission.test.ts',
      setup: {
        files: {
          app: fileRef('app'),
          'proxy.ts': fileRef('proxy.ts'),
          'next.config.ts': testingApi
            ? nextConfig.replace(
                'experimental: {',
                "experimental: { exposeTestingApiInProductionBuild: process.env.__NEXT_TEST_AXIS !== 'A',"
              )
            : nextConfig,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render$ = async (pathname: string, init?: RequestInit) =>
      cheerio.load(await (await fetch(next.url + pathname, init)).text())

    // Build files exist only in local production tests.
    test(
      'emits full segments only with Cache Components',
      { skip: forceGate('start') },
      async () => {
        const cacheComponents = Boolean(await gate(next, 'cacheComponents'))
        expect(
          await next.call<boolean>('hasFile', '.next/server/app/index.segments/_full.segment.rsc')
        ).toBe(cacheComponents)
        expect(
          await next.call<boolean>(
            'hasFile',
            '.next/server/app/full-segment-emission/concrete.segments/_full.segment.rsc'
          )
        ).toBe(cacheComponents)
        if (cacheComponents) {
          expect(
            await next.call<boolean>(
              'hasFile',
              '.next/server/app/full-segment-emission/static/[slug].segments/_full.segment.rsc'
            )
          ).toBe(true)
          expect(
            await next.call<string>(
              'readFile',
              '.next/server/app/full-segment-emission/static/[slug].html'
            )
          ).toContain('__NEXT_CLIENT_RESUME=fetch')
          expect(
            await next.call<string>(
              'readFile',
              '.next/server/app/full-segment-emission/static/known.html'
            )
          ).not.toContain('__NEXT_CLIENT_RESUME=fetch')
          expect(
            await next.call<boolean>(
              'hasFile',
              '.next/server/app/full-segment-emission/partial/[slug].segments/_full.segment.rsc'
            )
          ).toBe(true)
          const partial = JSON.parse(
            await next.call<string>(
              'readFile',
              '.next/server/app/full-segment-emission/partial/[slug].meta'
            )
          )
          expect(partial.postponed).toEqual(expect.any(String))
        }
      }
    )

    test('hydrates the retained fully static fallback', async ({ browser }) => {
      const segments: string[] = []
      await openPage(browser, next, '/full-segment-emission/static/hydrated', {
        recordLogs: true,
        beforePageLoad(page) {
          page.on('request', (request) => {
            const segment = request.headers()['next-router-segment-prefetch']
            if (segment) {
              segments.push(segment)
            }
          })
        },
      })
      expect(JSON.parse((await browser.locator('#params').first().textContent())!)).toEqual({
        slug: 'hydrated',
      })
      await browser.locator('#counter').first().click()
      await expect(browser.locator('#counter').first()).toHaveText('1')
      if (await gate(next, '!dev && cacheComponents')) {
        expect(segments).toContain('/_full')
      }
      await assertNoConsoleErrors(browser)
    })

    // This request originates in production fallback hydration.
    test('hydrates when the full request is rewritten to a concrete page', async ({ browser }) => {
      await forceGateLazy(next, '!dev && cacheComponents')
      const responses: number[] = []
      await openPage(browser, next, '/full-segment-emission/static/rewritten', {
        recordLogs: true,
        beforePageLoad(page) {
          page.on('response', (response) => {
            if (response.request().headers()['next-router-segment-prefetch'] === '/_full') {
              responses.push(response.status())
            }
          })
        },
      })
      expect(responses).toEqual([200])
      expect(JSON.parse((await browser.locator('#params').first().textContent())!)).toEqual({
        slug: 'known',
      })
      await browser.locator('#counter').first().click()
      await expect(browser.locator('#counter').first()).toHaveText('1')
      await assertNoConsoleErrors(browser)
    })

    test('resumes partial fallbacks without a full-segment request', async ({ browser }) => {
      const segments: string[] = []
      await openPage(browser, next, '/full-segment-emission/partial/resumed', {
        recordLogs: true,
        beforePageLoad(page) {
          page.on('request', (request) => {
            const segment = request.headers()['next-router-segment-prefetch']
            if (segment) {
              segments.push(segment)
            }
          })
        },
      })
      await expect(browser.locator('#partial-param').first()).toHaveText('resumed')
      expect(segments).not.toContain('/_full')
      await assertNoConsoleErrors(browser)
    })

    if (testingApi) {
      // The inspector bootstrap is emitted only by production testing builds.
      test('hydrates from the testing API full segment', async ({ browser }) => {
        await forceGateLazy(next, '!dev && cacheComponents')
        const segments: string[] = []
        await openPage(browser, next, '/', {
          recordLogs: true,
          async beforePageLoad(page) {
            await page.addInitScript(() => {
              document.cookie = 'next-instant-navigation-testing=1; path=/'
            })
            page.on('request', (request) => {
              const segment = request.headers()['next-router-segment-prefetch']
              if (segment) {
                segments.push(segment)
              }
            })
          },
        })
        await expect(browser.locator('p').first()).toHaveText('Full segment emission')
        expect(segments).toContain('/_full')
        await assertNoConsoleErrors(browser)
      })
    }

    test('applies the same emission policy after ISR', async () => {
      const before = (await render$('/full-segment-emission/isr'))('#generation').text()
      expect(
        (
          await fetch(next.url + '/full-segment-emission/revalidate', {
            method: 'POST',
          })
        ).status
      ).toBe(200)
      await expect(async () => {
        const after = (await render$('/full-segment-emission/isr'))('#generation').text()
        expect(after).not.toBe(before)
      }).toPass({ timeout: 3_000 })
      if (isNextStart) {
        const metadata = JSON.parse(
          await next.call<string>(
            'readFile',
            await next.call<string>('getPrerenderFilePath', '/full-segment-emission/isr', '.meta', {
              route: {
                kind: 'APP_PAGE',
                sourceRoute: '/full-segment-emission/isr/page',
              },
            })
          )
        )
        expect(metadata.segmentPaths.includes('/_full')).toBe(
          Boolean(await gate(next, 'cacheComponents'))
        )
      }
    })
  })
}
