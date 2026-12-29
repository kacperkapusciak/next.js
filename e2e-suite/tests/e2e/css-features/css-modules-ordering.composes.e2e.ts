// Ported from test/e2e/css-features/css-modules-ordering.composes.test.ts
// Sandbox: webpack
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const skip = process.env.IS_TURBOPACK_TEST
  ? 'composes ordering is not supported in Turbopack'
  : false
const skipInDev = isNextDev ? 'the source runs this only with next start' : false

async function checkBlackTitle(browser: Browser) {
  await browser.locator('#black-title').waitFor({ timeout: 5_000 })
  const titleColor = await browser.evaluate(() => {
    const el = document.querySelector('#black-title')
    return el ? window.getComputedStyle(el).color : ''
  })
  expect(titleColor).toBe('rgb(17, 17, 17)')
}

async function checkRedTitle(browser: Browser) {
  await browser.locator('#red-title').waitFor({ timeout: 5_000 })
  const titleColor = await browser.evaluate(() => {
    const el = document.querySelector('#red-title')
    return el ? window.getComputedStyle(el).color : ''
  })
  expect(titleColor).toBe('rgb(255, 0, 0)')
}

// `evaluate` returns JSON, so a missing element comes back as `null` and is
// turned into the `undefined` the source compares.
const stylesheetHref = async (browser: Browser) =>
  (await browser.evaluate(
    () => document.querySelector('link[rel=stylesheet][data-n-p]')?.getAttribute('href') ?? null
  )) ?? undefined

const injectedStyleHref = async (browser: Browser) =>
  (await browser.evaluate(
    () => document.querySelector('style[data-n-href]')?.getAttribute('data-n-href') ?? null
  )) ?? undefined

const injectedStylePrevSibling = (browser: Browser) =>
  browser.evaluate(() => {
    const el = document.querySelector('style[data-n-href]')?.previousSibling as Element | null
    return el?.getAttribute('data-n-css') ?? null
  })

// https://github.com/vercel/next.js/issues/12445
// This feature is not supported in Turbopack
test.describe('CSS Modules Composes Ordering', () => {
  for (const useLightningcss of [true, false]) {
    test.describe(`useLightningcss(${useLightningcss})`, { skip }, () => {
      const next = createNextApp({
        source: 'test/e2e/css-features/css-modules-ordering.composes.test.ts',
        setup: {
          files: fileRef('fixtures/composes-ordering'),
          nextConfig: {
            experimental: {
              useLightningcss,
            },
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should have correct color on index page (on load)', async ({ browser }) => {
        await openPage(browser, next, '/')
        await checkBlackTitle(browser)
      })

      test('should have correct color on index page (on hover)', async ({ browser }) => {
        await openPage(browser, next, '/')
        await checkBlackTitle(browser)
        await browser.locator('#link-other').hover()
        await expect(async () => {
          await checkBlackTitle(browser)
        }).toPass({ timeout: 3_000 })
      })

      test('should not change color on hover', { skip: skipInDev }, async ({ browser }) => {
        await openPage(browser, next, '/')
        await checkBlackTitle(browser)
        await browser.locator('#link-other').hover()
        await expect(async () => {
          await checkBlackTitle(browser)
        }).toPass({ timeout: 3_000 })
      })

      test('should have correct CSS injection order', { skip: skipInDev }, async ({ browser }) => {
        await openPage(browser, next, '/')
        await checkBlackTitle(browser)

        const prevSiblingHref = await browser.evaluate(() => {
          const el = document.querySelector('link[rel=stylesheet][data-n-p]')
            ?.previousSibling as Element | null
          return el?.getAttribute('href') ?? null
        })
        const currentPageHref = await stylesheetHref(browser)
        expect(prevSiblingHref).toBeDefined()
        expect(prevSiblingHref as string | null | undefined).toBe(currentPageHref)

        await browser.locator('#link-other').click()
        await checkRedTitle(browser)

        const newPrevSibling = await injectedStylePrevSibling(browser)
        const newPageHref = await injectedStyleHref(browser)
        expect(newPrevSibling).toBe('')
        expect(newPageHref).toBeDefined()
        expect(newPageHref).not.toBe(currentPageHref)

        await browser.locator('#link-index').click()
        await checkBlackTitle(browser)

        const newPrevSibling2 = await injectedStylePrevSibling(browser)
        const newPageHref2 = await injectedStyleHref(browser)
        expect(newPrevSibling2).toBe('')
        expect(newPageHref2).toBeDefined()
        expect(newPageHref2).toBe(currentPageHref)
      })

      test('should have correct color on index page (on nav from index)', async ({ browser }) => {
        await openPage(browser, next, '/')
        await checkBlackTitle(browser)
        await browser.locator('#link-other').click()

        await browser.locator('#link-index').waitFor({ timeout: 5_000 })
        await checkRedTitle(browser)

        await browser.locator('#link-index').click()
        await checkBlackTitle(browser)
      })

      test('should have correct color on index page (on nav from other)', async ({ browser }) => {
        await openPage(browser, next, '/other')
        await checkRedTitle(browser)
        await browser.locator('#link-index').click()

        await browser.locator('#link-other').waitFor({ timeout: 5_000 })
        await checkBlackTitle(browser)

        await browser.locator('#link-other').click()
        await checkRedTitle(browser)
      })
    })
  }
})
