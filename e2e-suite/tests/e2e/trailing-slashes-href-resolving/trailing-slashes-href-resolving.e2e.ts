// Ported from test/e2e/trailing-slashes-href-resolving/trailing-slashes-href-resolving.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

test.describe('href resolving trailing-slash', () => {
  const next = createNextApp({
    source: 'test/e2e/trailing-slashes-href-resolving/trailing-slashes-href-resolving.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should route to /blog/another/ correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-blog-another').click()

    await browser.locator('#another').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#another')).toHaveText('blog another')
  })

  test('should route to /blog/first-post/ correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-blog-post').click()

    await browser.locator('#slug').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#slug')).toHaveText('blog slug first-post')
  })

  test('should route to /catch-all/hello/world/ correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-catch-all-item').click()

    await browser.locator('#slug').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#slug')).toHaveText('catch-all slug hello/world')
  })

  test('should route to /catch-all/first/ correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-catch-all-first').click()

    await browser.locator('#first').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#first')).toHaveText('catch-all first')
  })

  test('should route to /another/ correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-another').click()

    await browser.locator('#another').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#another')).toHaveText('top level another')
  })

  test('should route to /top-level-slug/ correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-slug').click()

    await browser.locator('#slug').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#slug')).toHaveText('top level slug top-level-slug')
  })

  if (isNextStart) {
    test('should preload SSG routes correctly', async ({ browser }) => {
      await openPage(browser, next, '/')

      await expect
        .poll(
          async () => {
            const hrefs = await browser.evaluate<string[]>(
              'Object.keys(window.next.router.sdc)'
            )
            return [...hrefs]
              .sort()
              .map((href) => new URL(href).pathname.replace(/^\/_next\/data\/[^/]+/, ''))
          },
          { timeout: 3_000 }
        )
        .toEqual(['/top-level-slug.json', '/world.json'])
    })
  }
})
