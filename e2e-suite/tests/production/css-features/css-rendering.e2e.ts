// Ported from test/production/css-features/css-rendering.test.ts
// Sandbox: webpack
import { type Browser, test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss, innerText } from '../../../support/page.ts'

const source = 'test/production/css-features/css-rendering.test.ts'
const webpackOnly = 'webpack only'

function baseNextConfigWithLightning(useLightningcss: boolean) {
  return `module.exports = {
  onDemandEntries: {
    maxInactiveAge: 1000 * 60 * 60,
  },
  productionBrowserSourceMaps: true,
  experimental: {
    useLightningcss: ${useLightningcss},
  },
}
`
}

test.describe('CSS Support', () => {
  test.describe('CSS Import from node_modules', () => {
    test.describe('experimental.useLightningcss: true', () => {
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixtures/npm-import-bad'),
          dependencies: { nprogress: '0.2.0' },
          skipStart: true,
          overrideFiles: {
            'next.config.js': baseNextConfigWithLightning(true),
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      // Turbopack always uses Lightning CSS; webpack also runs the false case below.
      test('should build successfully without false nprogress resolution errors', async () => {
        const { exitCode, cliOutput } = await next.call<{ exitCode: number; cliOutput: string }>(
          'build'
        )
        expect(exitCode).toBe(0)
        expect(cliOutput).not.toMatch(/Can't resolve '[^']*?nprogress[^']*?'/)
        expect(cliOutput).not.toMatch(/Build error occurred/)
      })
    })

    // Webpack runs postcss/lightning toggles; Turbopack always uses Lightning CSS.
    test.describe(
      'experimental.useLightningcss: false',
      { skip: isTurbopack && webpackOnly },
      () => {
        const next = createNextApp({
          source,
          setup: {
            files: fileRef('fixtures/npm-import-bad'),
            dependencies: { nprogress: '0.2.0' },
            skipStart: true,
            overrideFiles: {
              'next.config.js': baseNextConfigWithLightning(false),
            },
          },
        })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        test('should build successfully without false nprogress resolution errors', async () => {
          const { exitCode, cliOutput } = await next.call<{ exitCode: number; cliOutput: string }>(
            'build'
          )
          expect(exitCode).toBe(0)
          expect(cliOutput).not.toMatch(/Can't resolve '[^']*?nprogress[^']*?'/)
          expect(cliOutput).not.toMatch(/Build error occurred/)
        })
      }
    )
  })

  // https://github.com/vercel/next.js/issues/18557
  test.describe('CSS page transition inject <style> with nonce so it works with CSP header', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/csp-style-src-nonce'),
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function checkGreenTitle(browser: Browser) {
      await browser.locator('#green-title').waitFor({ timeout: 5_000 })
      const titleColor = await computedCss(browser, '#green-title', 'color')
      expect(titleColor).toBe('rgb(0, 128, 0)')
    }

    async function checkBlueTitle(browser: Browser) {
      await browser.locator('#blue-title').waitFor({ timeout: 5_000 })
      const titleColor = await computedCss(browser, '#blue-title', 'color')
      expect(titleColor).toBe('rgb(0, 0, 255)')
    }

    test('should have correct color on index page (on load)', async ({ browser }) => {
      await openPage(browser, next, '/')
      await checkGreenTitle(browser)
    })

    test('should have correct color on index page (on hover)', async ({ browser }) => {
      await openPage(browser, next, '/')
      await checkGreenTitle(browser)
      await browser.locator('#link-other').hover()
      await expect(() => checkGreenTitle(browser)).toPass({ timeout: 3_000 })
    })

    test('should not change color on hover', async ({ browser }) => {
      await openPage(browser, next, '/')
      await checkGreenTitle(browser)
      await browser.locator('#link-other').hover()
      await expect(() => checkGreenTitle(browser)).toPass({ timeout: 3_000 })
    })

    test('should have correct CSS injection order', async ({ browser }) => {
      await openPage(browser, next, '/')
      // There's a better test for CSS order in test/e2e/app-dir/css-order, this test in particular should check the UI, not the implementation detail of the ordering.
      if (isTurbopack) {
        await checkGreenTitle(browser)

        await browser.locator('#link-other').click()
        await checkBlueTitle(browser)

        await browser.locator('#link-index').click()
        await checkGreenTitle(browser)
      } else {
        await checkGreenTitle(browser)

        const prevSiblingHref = await browser.evaluate(
          `document.querySelector('link[rel=stylesheet][data-n-p]').previousSibling.getAttribute('href')`
        )
        const currentPageHref = await browser.evaluate(
          `document.querySelector('link[rel=stylesheet][data-n-p]').getAttribute('href')`
        )
        expect(prevSiblingHref).toBeDefined()
        expect(prevSiblingHref).toBe(currentPageHref)

        await browser.locator('#link-other').click()
        await checkBlueTitle(browser)

        const newPrevSibling = await browser.evaluate(
          `document.querySelector('style[data-n-href]').previousSibling.getAttribute('data-n-css')`
        )
        const newPageHref = await browser.evaluate(
          `document.querySelector('style[data-n-href]').getAttribute('data-n-href')`
        )
        expect(newPrevSibling).toBe('VmVyY2Vs')
        expect(newPageHref).toBeDefined()
        expect(newPageHref).not.toBe(currentPageHref)

        await browser.locator('#link-index').click()
        await checkGreenTitle(browser)

        const newPrevSibling2 = await browser.evaluate(
          `document.querySelector('style[data-n-href]').previousSibling.getAttribute('data-n-css')`
        )
        const newPageHref2 = await browser.evaluate(
          `document.querySelector('style[data-n-href]').getAttribute('data-n-href')`
        )
        expect(newPrevSibling2).toBeTruthy()
        expect(newPageHref2).toBeDefined()
        expect(newPageHref2).toBe(currentPageHref)
      }
    })

    test('should have correct color on index page (on nav from index)', async ({ browser }) => {
      await openPage(browser, next, '/')
      await checkGreenTitle(browser)
      await browser.locator('#link-other').click()

      await browser.locator('#link-index').waitFor({ timeout: 5_000 })
      await checkBlueTitle(browser)

      await browser.locator('#link-index').click()
      await checkGreenTitle(browser)
    })

    test('should have correct color on index page (on nav from other)', async ({ browser }) => {
      await openPage(browser, next, '/other')
      await checkBlueTitle(browser)
      await browser.locator('#link-index').click()

      await browser.locator('#link-other').waitFor({ timeout: 5_000 })
      await checkGreenTitle(browser)

      await browser.locator('#link-other').click()
      await checkBlueTitle(browser)
    })
  })

  // Turbopack keeps styles which mirrors development with webpack. This test only checks a behavior for webpack.
  test.describe('CSS Cleanup on Render Failure', () => {
    test.describe(
      'experimental.useLightningcss: true',
      { skip: isTurbopack && webpackOnly },
      () => {
        const next = createNextApp({
          source,
          setup: {
            files: fileRef('fixtures/transition-cleanup'),
            overrideFiles: {
              'next.config.js': baseNextConfigWithLightning(true),
            },
          },
        })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        test('not have intermediary page styles on error rendering', async ({ browser }) => {
          await openPage(browser, next, '/')
          await browser.locator('#black-title').waitFor({ timeout: 5_000 })
          const titleColor = await computedCss(browser, '#black-title', 'color')
          expect(titleColor).toBe('rgb(17, 17, 17)')

          const currentPageStyles = await browser.evaluate(
            `!!document.querySelector('link[rel=stylesheet][data-n-p]')`
          )
          expect(currentPageStyles).toBe(true)

          await browser.locator('#link-other').click()
          await expect
            .poll(() => innerText(browser, 'body'), { timeout: 3_000 })
            .toBe(
              'Application error: a client-side exception has occurred while loading localhost (see the browser console for more information).'
            )

          const newPageStyles = await browser.evaluate(
            `!!document.querySelector('link[rel=stylesheet][data-n-p]')`
          )
          expect(newPageStyles).toBeFalsy()

          const allPageStyles = await browser.evaluate(
            `!!document.querySelector('link[rel=stylesheet]')`
          )
          expect(allPageStyles).toBeFalsy()
        })
      }
    )
    test.describe(
      'experimental.useLightningcss: false',
      { skip: isTurbopack && webpackOnly },
      () => {
        const next = createNextApp({
          source,
          setup: {
            files: fileRef('fixtures/transition-cleanup'),
            overrideFiles: {
              'next.config.js': baseNextConfigWithLightning(false),
            },
          },
        })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        // oxlint-disable-next-line jest-js/no-identical-title
        test('not have intermediary page styles on error rendering', async ({ browser }) => {
          await openPage(browser, next, '/')
          await browser.locator('#black-title').waitFor({ timeout: 5_000 })
          const titleColor = await computedCss(browser, '#black-title', 'color')
          expect(titleColor).toBe('rgb(17, 17, 17)')

          const currentPageStyles = await browser.evaluate(
            `!!document.querySelector('link[rel=stylesheet][data-n-p]')`
          )
          expect(currentPageStyles).toBe(true)

          await browser.locator('#link-other').click()
          await expect
            .poll(() => innerText(browser, 'body'), { timeout: 3_000 })
            .toBe(
              'Application error: a client-side exception has occurred while loading localhost (see the browser console for more information).'
            )

          const newPageStyles = await browser.evaluate(
            `!!document.querySelector('link[rel=stylesheet][data-n-p]')`
          )
          expect(newPageStyles).toBeFalsy()

          const allPageStyles = await browser.evaluate(
            `!!document.querySelector('link[rel=stylesheet]')`
          )
          expect(allPageStyles).toBeFalsy()
        })
      }
    )
  })

  // TODO: Port by running build, starting the server, deleting emitted CSS from `.next`, then asserting client navigation — needs lifecycle beyond `nextTestSetup` (post-start filesystem mutation + no restart API).
  test.describe('Page reload on CSS missing', { skip: 'Skipped in the source' }, () => {})

  // TODO: Port by running build+start, deleting `_buildManifest.js` under `.next/static/<BUILD_ID>/`, then asserting hydration — needs post-start `.next` mutation while the server stays up.
  test.describe(
    'Page hydrates with CSS and not waiting on dependencies',
    { skip: 'Skipped in the source' },
    () => {}
  )
})
