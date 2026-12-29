// The body of test/e2e/app-dir/actions/app-action-fetch.test.ts, for its variants.
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { text } from './app-action.util.ts'
import { registerClientFetchTests } from './app-action-fetch-client.util.ts'

const isTurbopack = !!process.env.IS_TURBOPACK_TEST
const isRspack = !!process.env.NEXT_RSPACK

export function registerFetchActionTests(app: NextAppOptions) {
  test.describe('app-dir action handling', () => {
    const next = createNextApp(app)
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should trigger a refresh for a server action that also dispatches a navigation event', async ({
      browser,
    }) => {
      await openPage(browser, next, '/revalidate')
      let initialJustPutit = await text(browser, '#justputit')

      // this triggers a revalidate + redirect in a client component
      await browser.locator('#redirect-revalidate-client').click()
      await expect(async () => {
        expect(await browser.url()).toBe(`${next.url}/revalidate?foo=bar`)

        expect(await text(browser, '#justputit')).not.toBe(initialJustPutit)
      }).toPass({ timeout: 3000 })

      // this triggers a revalidate + redirect in a server component
      await openPage(browser, next, '/revalidate')
      initialJustPutit = await text(browser, '#justputit')
      await browser.locator('#redirect-revalidate').click()
      await expect(async () => {
        expect(await text(browser, '#justputit')).not.toBe(initialJustPutit)

        expect(await browser.url()).toBe(`${next.url}/revalidate?foo=bar`)
      }).toPass({ timeout: 3000 })
    })

    test.describe('fetch actions', () => {
      if (!isNextDev || isTurbopack || isRspack) {
        registerClientFetchTests(next)
      }

      test('should handle revalidatePath', async ({ browser }) => {
        await openPage(browser, next, '/revalidate')
        const randomNumber = await text(browser, '#random-number')
        const justPutIt = await text(browser, '#justputit')
        const thankYouNext = await text(browser, '#thankyounext')

        await browser.locator('#revalidate-path').click()

        await expect(async () => {
          const newRandomNumber = await text(browser, '#random-number')
          const newJustPutIt = await text(browser, '#justputit')
          const newThankYouNext = await text(browser, '#thankyounext')

          expect(newRandomNumber).not.toBe(randomNumber)
          expect(newJustPutIt).not.toBe(justPutIt)
          expect(newThankYouNext).not.toBe(thankYouNext)
        }).toPass({ timeout: 3000 })
      })

      test('should handle revalidateTag', async ({ browser }) => {
        await openPage(browser, next, '/revalidate')
        const randomNumber = await text(browser, '#random-number')
        const justPutIt = await text(browser, '#justputit')
        const thankYouNext = await text(browser, '#thankyounext')

        await browser.locator('#revalidate-justputit').click()

        await expect(async () => {
          const newRandomNumber = await text(browser, '#random-number')
          const newJustPutIt = await text(browser, '#justputit')
          const newThankYouNext = await text(browser, '#thankyounext')

          expect(newRandomNumber).not.toBe(randomNumber)
          expect(newJustPutIt).not.toBe(justPutIt)
          expect(newThankYouNext).toBe(thankYouNext)
        }).toPass({ timeout: 3000 })
      })

      test(
        'should handle revalidateTag + redirect',
        { skip: 'TODO: investigate flakey behavior with revalidate' },
        async ({ browser }) => {
          await openPage(browser, next, '/revalidate')
          const randomNumber = await text(browser, '#random-number')
          const justPutIt = await text(browser, '#justputit')
          const thankYouNext = await text(browser, '#thankyounext')

          await browser.locator('#revalidate-path-redirect').click()

          await expect(async () => {
            const newRandomNumber = await text(browser, '#random-number')
            const newJustPutIt = await text(browser, '#justputit')
            const newThankYouNext = await text(browser, '#thankyounext')

            expect(newRandomNumber).toBe(randomNumber)
            expect(newJustPutIt).not.toBe(justPutIt)
            expect(newThankYouNext).toBe(thankYouNext)
          }).toPass({ timeout: 3000 })
        }
      )

      test('should store revalidation data in the prefetch cache', async ({ browser }) => {
        await openPage(browser, next, '/revalidate')
        const justPutIt = await text(browser, '#justputit')
        await browser.locator('#revalidate-justputit').click()

        await expect.poll(() => text(browser, '#justputit'), { timeout: 3000 }).not.toBe(justPutIt)

        const newJustPutIt = await text(browser, '#justputit')

        await browser.locator('#navigate-client').click()
        await browser.locator('#inc').waitFor({ timeout: 10_000 })
        await browser.locator('#navigate-revalidate').click()
        await browser.locator('#revalidate-justputit').waitFor({ timeout: 10_000 })

        const newJustPutIt2 = await text(browser, '#justputit')

        expect(newJustPutIt).toEqual(newJustPutIt2)
      })

      test('should revalidate when cookies.set is called', async ({ browser }) => {
        await openPage(browser, next, '/revalidate')
        const randomNumber = await text(browser, '#random-cookie')

        await browser.locator('#set-cookie').click()

        await expect
          .poll(() => text(browser, '#random-cookie'), { timeout: 3000 })
          .not.toBe(randomNumber)
      })

      test('should invalidate client cache on other routes when cookies.set is called', async ({
        browser,
      }) => {
        await openPage(browser, next, '/mutate-cookie')
        await browser.locator('#update-cookie').click()

        let cookie = ''
        await expect(async () => {
          cookie = await text(browser, '#value')
          expect(parseInt(cookie)).toBeGreaterThan(0)
        }).toPass({ timeout: 3000 })

        // Make sure the route is cached
        await browser.locator('#page-2').click()
        await browser.locator('#back').click()

        // Modify the cookie
        await browser.locator('#update-cookie').click()
        let newCookie = ''
        await expect(async () => {
          newCookie = await text(browser, '#value')
          expect(newCookie).not.toBe(cookie)
          expect(parseInt(newCookie)).toBeGreaterThan(0)
        }).toPass({ timeout: 3000 })

        // Navigate to another page and make sure the cookie is not cached
        await browser.locator('#page-2').click()
        const otherPageCookie = await text(browser, '#value')
        expect(otherPageCookie).toEqual(newCookie)
      })

      // TODO: investigate flakey behavior with revalidate
      test('should revalidate when cookies.set is called in a client action', async ({
        browser,
      }) => {
        const readRandomCookie = async (): Promise<string> =>
          JSON.parse(await text(browser, '#random-cookie')).cookie.value

        // The source shares one browser context between tests, so it starts with the
        // cookie an earlier test set. Here every test starts without cookies.
        await browser.setCookies([{ url: next.url, name: 'random', value: '0.5' }])

        await openPage(browser, next, '/revalidate')
        await browser.reload()

        let randomCookie = ''
        await expect(async () => {
          randomCookie = await readRandomCookie()
        }).toPass({ timeout: 3000 })

        await browser.locator('#another').click()
        await expect(browser.locator('#title')).toHaveText('another route', { timeout: 3000 })

        const newRandomCookie = await readRandomCookie()

        // Should be the same value
        expect(randomCookie).toEqual(newRandomCookie)

        await browser.locator('#back').click()

        // Modify the cookie
        await browser.locator('#set-cookie').click()

        // Should be different
        let revalidatedRandomCookie = ''
        await expect(async () => {
          revalidatedRandomCookie = await readRandomCookie()
          expect(revalidatedRandomCookie).not.toBe(randomCookie)
        }).toPass({ timeout: 3000 })

        await browser.locator('#another').click()

        // The other page should be revalidated too
        await expect(async () => {
          expect(revalidatedRandomCookie).toBe(await readRandomCookie())
        }).toPass({ timeout: 3000 })
      })

      test.each(['tag', 'path'])(
        'should invalidate client cache when %s is revalidated',
        async (type, { browser }) => {
          await openPage(browser, next, '/revalidate')
          await browser.reload()

          const original = await text(browser, '#thankyounext')

          await browser.locator('#another').click()
          await expect(browser.locator('#title')).toHaveText('another route', { timeout: 3000 })

          await expect
            .poll(() => text(browser, '#thankyounext'), { timeout: 3000 })
            .toEqual(original)

          await browser.locator('#back').click()
          await expect(browser.locator('#title')).toHaveText('revalidate', { timeout: 3000 })

          switch (type) {
            case 'tag':
              await browser.locator('#revalidate-thankyounext').click()
              break
            case 'path':
              await browser.locator('#revalidate-path').click()
              break
            default:
              throw new Error(`Invalid type: ${type}`)
          }

          // Should be different
          let revalidated = ''
          await expect(async () => {
            revalidated = await text(browser, '#thankyounext')
            expect(revalidated).not.toBe(original)
          }).toPass({ timeout: 3000 })

          await browser.locator('#another').click()
          await expect(browser.locator('#title')).toHaveText('another route', { timeout: 3000 })

          // The other page should be revalidated too
          await expect
            .poll(() => text(browser, '#thankyounext'), { timeout: 3000 })
            .toBe(revalidated)
        }
      )
    })

    test.describe('caching disabled by default', () => {
      const getNumber = async (browser: Browser) => JSON.parse(await text(browser, '#fetched-data'))

      test('should use no-store as default for server action', async ({ browser }) => {
        await openPage(browser, next, '/no-caching-in-actions')
        await browser.locator('#trigger-fetch').click()
        await browser.locator('#fetched-data').waitFor({ timeout: 10_000 })

        const firstNumber = await getNumber(browser)

        await browser.locator('#trigger-fetch').click()

        // Expect that the number changes on each click
        await expect.poll(() => getNumber(browser), { timeout: 3000 }).not.toBe(firstNumber)
      })

      test('should not override force-cache in server action', async ({ browser }) => {
        await openPage(browser, next, '/no-caching-in-actions/force-cache')
        await browser.locator('#trigger-fetch').click()
        await browser.locator('#fetched-data').waitFor({ timeout: 10_000 })

        const firstNumber = await getNumber(browser)

        await browser.locator('#trigger-fetch').click()

        // Expect that the number is the same on each click
        await expect.poll(() => getNumber(browser), { timeout: 3000 }).toBe(firstNumber)
      })

      // Implicit force-cache
      test('should not override revalidate in server action', async ({ browser }) => {
        await openPage(browser, next, '/no-caching-in-actions/revalidate')
        await browser.locator('#trigger-fetch').click()
        await browser.locator('#fetched-data').waitFor({ timeout: 10_000 })

        const firstNumber = await getNumber(browser)

        await browser.locator('#trigger-fetch').click()

        // Expect that the number is the same on each click
        await expect.poll(() => getNumber(browser), { timeout: 3000 }).toBe(firstNumber)
      })
    })
  })
}
