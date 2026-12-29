// Ported from test/e2e/app-dir/fallback-shell-revalidation/fallback-shell-revalidation.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { gate, forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'
import { livePage } from '../../../../support/live-page.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

// Automatic prefetching requires a production server.
//
// The legacy Vercel builder puts this fallback's HTML and RSC in separate
// revalidation groups, so their cached values can differ.
test.describe(
  'fallback-shell-revalidation',
  { skip: forceGate('prefetching && (!vercel || adapter)') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/fallback-shell-revalidation/fallback-shell-revalidation.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render$ = async (pathname: string, init?: RequestInit) =>
      cheerio.load(await (await fetch(next.url + pathname, init)).text())

    test('serves the same regenerated shell in HTML and segment prefetches', async ({
      browser,
    }) => {
      const pathname = '/fallback-shell-revalidation/a/b'
      const before = await render$(pathname)
      const previousGeneration = before('#generation').text()
      expect(previousGeneration).not.toBe('')

      const revalidation = await fetch(next.url + '/fallback-shell-revalidation/revalidate', {
        method: 'POST',
      })
      expect(revalidation.status).toBe(200)

      let generation = ''
      await expect(async () => {
        const response = await fetch(next.url + pathname)
        expect(response.status).toBe(200)
        const $ = cheerio.load(await response.text())
        generation = $('#generation').text()
        expect(generation).not.toBe('')
        expect(generation).not.toBe(previousGeneration)
        if (await gate(next, 'vercel')) {
          expect(response.headers.get('x-vercel-cache')).toBe('HIT')
        }
      }).toPass({ timeout: isNextDeploy ? 30_000 : 3_000 })

      await openPage(browser, next, '/')
      const act = createRouterAct(livePage(), { includeAppShellRequests: true })
      await act(
        async () => {
          await browser.locator(`input[data-link-accordion="${pathname}"]`).first().click()
        },
        // HTML and prefetched segments must share one prerendered shell. A
        // separate prerender per output would produce different cached UUIDs
        // and violate that requirement.
        { includes: generation }
      )

      await act(async () => {
        await browser.locator(`a[href="${pathname}"]`).first().click()
      })
      await expect(browser.locator('#generation').first()).toHaveText(generation)
      await expect(browser.locator('#params').first()).toHaveText('a/b')
    })
  }
)
