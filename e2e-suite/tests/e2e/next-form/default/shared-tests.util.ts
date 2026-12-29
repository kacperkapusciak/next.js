import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { waitForElement } from '../../browser-wrapper.util.ts'

const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18
const react19Only = { skip: isReact18 && 'only supported in React 19.x' }

// These tests are defined here and used in `app-dir.test.ts` and
// `pages-dir.test.ts` so that both test suites can be run in parallel.
export function runSharedTests(source: string, type: 'app' | 'pages') {
  test.describe(`next-form - ${type} dir`, () => {
    const next = createNextApp({
      source,
      setup: {
        nextConfig: {
          typescript: {
            ignoreBuildErrors: true,
          },
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const isAppDir = type === 'app'
    const pathPrefix = isAppDir ? '' : '/pages-dir'

    test(
      'should soft-navigate on submit' + (isAppDir ? ' and show the prefetched loading state' : ''),
      async ({ browser }) => {
        await openPage(browser, next, pathPrefix + '/forms/basic')
        const navigationTracker = await trackMpaNavs(browser)

        await browser.locator('input[name="query"]').first().fill('my search')

        await browser.locator('[type="submit"]').first().click()

        if (isAppDir) {
          // we should have prefetched a loading state, so it should be displayed
          await waitForElement(browser, '#loading')
        }

        const result = await (await waitForElement(browser, '#search-results')).textContent()
        expect(result).toMatch(/query: "my search"/)

        expect(await navigationTracker.didMpaNavigate()).toBe(false)
      }
    )

    test('should soft-navigate to the formAction url of the submitter', async ({ browser }) => {
      await openPage(browser, next, pathPrefix + '/forms/button-formaction')
      const navigationTracker = await trackMpaNavs(browser)

      await browser.locator('input[name="query"]').first().fill('my search')

      await browser.locator('[type="submit"]').first().click()

      // we didn't prefetch a loading state, so we don't know if it'll be displayed
      // TODO: is this correct? it'll probably be there in dev, but what about prod?
      // await waitForElement(browser, '#loading')

      const result = await (await waitForElement(browser, '#search-results')).textContent()
      expect(result).toMatch(/query: "my search"/)

      expect(await navigationTracker.didMpaNavigate()).toBe(false)
    })

    // `<form action={someFunction}>` is only supported in React 19.x
    test.describe('functions passed to action', react19Only, () => {
      test.each([
        {
          name: 'client action',
          path: '/forms/with-function/action-client',
        },
        ...(isAppDir
          ? [
              {
                name: 'server action',
                path: '/forms/with-function/action-server',
              },
              {
                name: 'server action (closure)',
                path: '/forms/with-function/action-server-closure',
              },
            ]
          : []),
      ])('runs $name', async ({ path }, { browser }) => {
        await openPage(browser, next, pathPrefix + path)
        const navigationTracker = await trackMpaNavs(browser) // actions should not MPA-navigate either.

        await browser.locator('input[name="query"]').first().fill('will not be a search')

        await browser.locator('[type="submit"]').first().click()

        const result = await (await waitForElement(browser, '#redirected-results')).textContent()
        expect(result).toMatch(/query: "will not be a search"/)

        expect(await navigationTracker.didMpaNavigate()).toBe(false)
      })
    })

    // `<button formAction={someFunction}>` is only supported in React 19.x
    test.describe('functions passed to formAction', react19Only, () => {
      test.each([
        {
          // TODO(lubieowoce): figure out why the client navigation is failing in pages dir
          // (see "pages-dir/forms/with-function/button-formaction-client/index.tsx" for more)
          name: 'client action',
          path: '/forms/with-function/button-formaction-client',
        },
        ...(isAppDir
          ? [
              {
                name: 'server action',
                path: '/forms/with-function/button-formaction-server',
              },
              {
                name: 'server action (closure)',
                path: '/forms/with-function/button-formaction-server-closure',
              },
            ]
          : []),
      ])(
        "runs $name from submitter and doesn't warn about unsupported attributes",
        async ({ path }, { browser }) => {
          await openPage(browser, next, pathPrefix + path, { recordLogs: true })
          const navigationTracker = await trackMpaNavs(browser) // actions should not MPA-navigate either.

          await browser.locator('input[name="query"]').first().fill('will not be a search')

          await browser.locator('[type="submit"]').first().click()

          const result = await (await waitForElement(browser, '#redirected-results')).textContent()
          expect(result).toMatch(/query: "will not be a search"/)

          expect(await navigationTracker.didMpaNavigate()).toBe(false)

          if (isNextDev) {
            const logs = (await browserLogs(browser)).map((item) => item.message)

            expect(
              logs.filter((message) =>
                /<Form>'s `.+?` was set to an unsupported value/.test(message)
              )
            ).toEqual([])
          }
        }
      )
    })

    test.describe('unsupported attributes on submitter', () => {
      test.each([
        { name: 'formEncType', baseName: 'encType' },
        { name: 'formMethod', baseName: 'method' },
        { name: 'formTarget', baseName: 'target' },
      ])(
        'should warn if submitter sets "$name" to an unsupported value and fall back to default submit behavior',
        async ({ name: attributeName, baseName: attributeBaseName }, { browser }) => {
          await openPage(
            browser,
            next,
            pathPrefix + `/forms/button-formaction-unsupported?attribute=${attributeName}`,
            { recordLogs: true }
          )

          await browser.locator('[type="submit"]').first().click()

          const logs = await browserLogs(browser)

          if (isNextDev) {
            expect(logs).toContain(
              expect.objectContaining({
                source: 'error',
                message: expect.stringContaining(
                  `<Form>'s \`${attributeBaseName}\` was set to an unsupported value`
                ),
              })
            )
          }

          expect(logs).toContain(
            expect.objectContaining({
              source: 'log',
              message: expect.stringContaining(
                'correct: default submit behavior was not prevented'
              ),
            })
          )
          expect(logs).not.toContain(
            expect.objectContaining({
              source: 'log',
              message: expect.stringContaining('incorrect: default submit behavior was prevented'),
            })
          )
        }
      )
    })

    test('does not push a new history entry if `replace` is passed', async ({ browser }) => {
      await openPage(browser, next, pathPrefix + `/forms/with-replace`)
      const navigationTracker = await trackMpaNavs(browser)

      // apparently this is usually not 1...?
      const prevHistoryLength = await browser.evaluate<number>(`history.length`)

      await browser.locator('[type="submit"]').first().click()

      await waitForElement(browser, '#search-results')

      expect(await navigationTracker.didMpaNavigate()).toBe(false)
      expect(await browser.evaluate<number>(`history.length`)).toEqual(prevHistoryLength)
    })

    test('does not navigate if preventDefault is called in onSubmit', async ({ browser }) => {
      await openPage(browser, next, pathPrefix + `/forms/with-onsubmit-preventdefault`)

      await browser.locator('[type="submit"]').first().click()

      // see fixture code for explanation why we expect this

      await waitForElement(browser, '#redirected-results')
      expect(new URL(await browser.url()).pathname).toEqual(pathPrefix + '/redirected-from-action')
    })

    test('url-encodes file inputs, but warns about them', async ({ browser }) => {
      await openPage(browser, next, pathPrefix + `/forms/with-file-input`, { recordLogs: true })

      const fileInputSelector = 'input[type="file"]'
      // Fake a file to upload
      await browser.evaluate((selector: string) => {
        const fileInput = document.querySelector<HTMLInputElement>(selector)!
        const file = new File(['hello'], 'hello.txt', { type: 'text/plain' })
        const list = new DataTransfer()
        list.items.add(file)
        fileInput.files = list.files
        return null
      }, fileInputSelector)

      await browser.locator('input[name="query"]').first().fill('my search')

      await browser.locator('[type="submit"]').first().click()

      if (isNextDev) {
        const logs = await browserLogs(browser)
        expect(logs).toContain(
          expect.objectContaining({
            source: 'warning',
            message: expect.stringContaining(
              `<Form> only supports file inputs if \`action\` is a function`
            ),
          })
        )
      }

      const result = await (await waitForElement(browser, '#search-results')).textContent()
      expect(result).toMatch(/query: "my search"/)

      const url = new URL(await browser.url())
      expect([...url.searchParams.entries()]).toEqual([
        ['query', 'my search'],
        ['file', 'hello.txt'],
      ])
    })
  })

  async function trackMpaNavs(browser: Browser) {
    const id = Date.now()
    await browser.evaluate(`window.__MPA_NAV_ID = ${id}`)
    return {
      async didMpaNavigate() {
        const maybeId = await browser.evaluate(`window.__MPA_NAV_ID ?? null`)
        return id !== maybeId
      },
    }
  }
}
