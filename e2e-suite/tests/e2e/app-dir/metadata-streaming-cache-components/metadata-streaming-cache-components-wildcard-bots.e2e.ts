// Ported from test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-wildcard-bots.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'
import { expectBlockingMetadata } from './stream-until-fallback.util.ts'

test.describe(
  'metadata streaming with Cache Components and a wildcard bot list',
  { skip: isNextDev && 'the source skips dev' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/metadata-streaming-cache-components/metadata-streaming-cache-components-wildcard-bots.test.ts',
      setup: {
        overrideFiles: {
          'next.config.js': `
          module.exports = {
            cacheComponents: true,
            htmlLimitedBots: /.*/,
          }
        `,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('reuses cached segment prefetches when every user agent requires blocking metadata', async ({
      browser,
    }) => {
      let page!: LivePage
      const segments: Array<Promise<{ status: number; headers: Record<string, string> }>> = []
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
          page.on('response', (response) => {
            const request = response.request()
            if (
              request.headers()['next-router-segment-prefetch'] !== undefined &&
              new URL(request.url()).pathname.startsWith('/dynamic-metadata/partial')
            ) {
              segments.push(
                response.allHeaders().then((headers) => ({
                  status: response.status(),
                  headers,
                }))
              )
            }
          })
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })
      await act(
        async () => {
          await browser
            .locator('input[data-link-accordion="/dynamic-metadata/partial"]')
            .click({ timeout: 5_000 })
        },
        { includes: 'Suspenseful Layout', kind: 'static' }
      )

      const isVercel = !forceGate('vercel')
      const isLegacyVercelDeploy = !forceGate('vercel && !adapter')
      const responses = await Promise.all(segments)
      expect(responses.length).toBeGreaterThan(0)
      for (const response of responses) {
        expect(response.status).toBe(200)
        // The legacy builder copies HTML metadata headers onto segment outputs.
        // It does not emit the deployment policy that consumes this marker.
        if (!isLegacyVercelDeploy) {
          expect(response.headers['x-next-prelude-metadata']).toBeUndefined()
        }
        if (isVercel) {
          expect(response.headers['x-nextjs-postponed']).toBe('2')
          // The CDN reports seeded prerenders as PRERENDER.
          expect(['HIT', 'PRERENDER']).toContain(response.headers['x-vercel-cache'])
        }
      }

      const heading = browser.locator('h2')
      await act(
        async () => {
          await browser
            .locator('a[href="/dynamic-metadata/partial"]')
            .click({ timeout: 5_000 })
          await heading.waitFor({ timeout: 5_000 })
          await expect(heading).toHaveText('Suspenseful Layout')
        },
        isVercel ? undefined : 'no-requests'
      )
      await heading.waitFor({ timeout: 5_000 })
      await expect(heading).toHaveText('Suspenseful Layout')
      await browser.locator('.container').waitFor({ timeout: 5_000 })
      await expect(browser.locator('.container')).toContainText('suspended component')
    })

    test.each(['MyBrowser', 'Googlebot'])(
      'should block metadata while continuing to stream the body for %s',
      async (userAgent) => {
        await expectBlockingMetadata(next.url, userAgent)
      }
    )
  }
)
