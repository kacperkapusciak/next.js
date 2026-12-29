// Ported from runParallelRoutes() in test/e2e/app-dir/parallel-routes-and-interception-utils.ts,
// for its dev shard 'navigation'.
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'
import { text } from '../../e2e/app-dir/actions/app-action.util.ts'

/** `check(() => browser.waitForElementByCss(selector).text(), expected)`: 30 tries, 1 s apart. */
async function checkText(browser: Browser, selector: string, expected: string | RegExp) {
  const content = expect.poll(() => text(browser, selector, 10_000), {
    timeout: 30_000,
    intervals: [1_000],
  })
  if (typeof expected === 'string') await content.toBe(expected)
  else await content.toMatch(expected)
}

export function registerParallelRoutesNavigation({
  source,
  trailingSlash,
}: {
  source: string
  trailingSlash: boolean
}) {
  test.describe(`parallel-routes-and-interception (trailingSlash: ${trailingSlash})`, () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('../../e2e/app-dir/parallel-routes-and-interception'),
        overrideFiles: {
          'next.config.js': `module.exports = {
  trailingSlash: ${trailingSlash},
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/foo', destination: '/en/foo' },
        { source: '/photos', destination: '/en/photos' },
      ],
    }
  },
}
`,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test.describe('parallel routes', () => {
      test('should apply the catch-all route to the parallel route if no matching route is found', async ({
        browser,
      }) => {
        await openPage(browser, next, '/parallel-catchall')

        await browser
          .locator(`[href="/parallel-catchall/bar${trailingSlash ? '/' : ''}"]`)
          .first()
          .click({ timeout: 5_000 })
        await checkText(browser, '#main', 'bar slot')
        await checkText(browser, '#slot-content', 'slot catchall')

        await browser
          .locator(`[href="/parallel-catchall/foo${trailingSlash ? '/' : ''}"]`)
          .first()
          .click({ timeout: 5_000 })
        await checkText(browser, '#main', 'foo')
        await checkText(browser, '#slot-content', 'foo slot')

        await browser
          .locator(`[href="/parallel-catchall/baz${trailingSlash ? '/' : ''}"]`)
          .first()
          .click({ timeout: 5_000 })
        await checkText(browser, '#main', /main catchall/)
        await checkText(browser, '#main', /catchall page client component/)
        await checkText(browser, '#slot-content', 'baz slot')
      })

      test('should match the catch-all routes of the more specific path, if there is more than one catch-all route', async ({
        browser,
      }) => {
        await openPage(browser, next, '/parallel-nested-catchall')

        await browser
          .locator(`[href="/parallel-nested-catchall/foo${trailingSlash ? '/' : ''}"]`)
          .first()
          .click({ timeout: 5_000 })
        await checkText(browser, '#main', 'foo')
        await checkText(browser, '#slot-content', 'foo slot')

        await browser
          .locator(`[href="/parallel-nested-catchall/bar${trailingSlash ? '/' : ''}"]`)
          .first()
          .click({ timeout: 5_000 })
        await checkText(browser, '#main', 'bar')
        await checkText(browser, '#slot-content', 'slot catchall')

        await browser
          .locator(`[href="/parallel-nested-catchall/foo/123${trailingSlash ? '/' : ''}"]`)
          .first()
          .click({ timeout: 5_000 })
        await checkText(browser, '#main', 'foo id')
        await checkText(browser, '#slot-content', 'foo id catchAll')
      })

      test('should navigate with a link with prefetch=false', async ({ browser }) => {
        await openPage(browser, next, '/parallel-prefetch-false')

        // check if the default view loads
        await checkText(browser, '#default-parallel', 'default view for parallel')

        // check that navigating to /foo re-renders the layout to display @parallel/foo
        await expect
          .poll(
            async () => {
              await browser
                .locator(`[href="/parallel-prefetch-false/foo${trailingSlash ? '/' : ''}"]`)
                .first()
                .click({ timeout: 5_000 })
              return text(browser, '#parallel-foo', 10_000)
            },
            { timeout: 30_000, intervals: [1_000] }
          )
          .toBe('parallel for foo')
      })

      test('should display all parallel route params with useParams', async ({ browser }) => {
        await openPage(browser, next, '/parallel-dynamic/foo/bar')

        await checkText(browser, '#foo', `{"slug":"foo","id":"bar"}`)

        await checkText(browser, '#bar', `{"slug":"foo","id":"bar"}`)
      })

      test('should load CSS for a default page that exports another page', async ({ browser }) => {
        await openPage(browser, next, '/default-css')

        expect(await computedCss(browser, '#red-text', 'color')).toBe('rgb(255, 0, 0)')

        // the more page will now be using the page's `default.tsx` file, which re-exports the root page.
        await browser
          .locator(`[href="/default-css/more${trailingSlash ? '/' : ''}"]`)
          .first()
          .click({ timeout: 5_000 })

        expect(await computedCss(browser, '#red-text', 'color')).toBe('rgb(255, 0, 0)')

        // ensure that everything still works on a fresh load
        await browser.reload()

        expect(await computedCss(browser, '#red-text', 'color')).toBe('rgb(255, 0, 0)')
      })

      // FIXME: Flaky test
      test('should handle a loading state', async ({ browser }) => {
        await openPage(browser, next, '/with-loading')
        expect(await text(browser, '#slot')).toBe('Root Slot')
        expect(await text(browser, '#children')).toBe('Root Page')

        // should have triggered a loading state
        await browser
          .locator(`[href="/with-loading/foo${trailingSlash ? '/' : ''}"]`)
          .first()
          .click({ timeout: 5_000 })
        expect(await text(browser, '#loading-page', 10_000)).toBe('Loading...')

        // should eventually load the full page
        await expect(async () => {
          expect(await text(browser, '#slot')).toBe('Nested Slot')
          expect(await text(browser, '#children')).toBe('Welcome to Foo Page')
        }).toPass({ timeout: 3_000 })
      })

      if (isNextDev) {
        test('should support parallel routes with no page component', async ({ browser }) => {
          await openPage(browser, next, '/parallel-no-page/foo')
          const timestamp = await text(browser, '#timestamp')

          await setTimeout(3000)

          // an invalid response triggers a fast refresh, so if the timestamp doesn't update, this behaved correctly
          await expect
            .poll(() => text(browser, '#timestamp'), { timeout: 30_000, intervals: [1_000] })
            .toBe(timestamp)
        })

        test('should support nested parallel routes', async ({ browser }) => {
          await openPage(browser, next, '/parallel-nested/home/nested')
          const timestamp = await text(browser, '#timestamp')

          await setTimeout(3000)

          // an invalid response triggers a fast refresh, so if the timestamp doesn't update, this behaved correctly
          await expect
            .poll(() => text(browser, '#timestamp'), { timeout: 30_000, intervals: [1_000] })
            .toBe(timestamp)
        })
      }
    })
  })
}
