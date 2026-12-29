// Ported from test/development/pages-dir/client-navigation/index.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox, overlay } from '../../../../support/overlay.ts'

const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18
const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('Client Navigation', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/index.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with empty getInitialProps()', () => {
    test('should render a redbox', async ({ browser }) => {
      const pageErrors: string[] = []
      await openPage(browser, next, '/nav', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error) => {
            pageErrors.push(error.message)
          })
        },
      })
      await browser.locator('#empty-props').click()
      await expectRedbox(
        browser,
        `
       {
         "description": ""EmptyInitialPropsPage.getInitialProps()" should resolve to an object. But found "null" instead.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
      expect(pageErrors).toEqual([
        '"EmptyInitialPropsPage.getInitialProps()" should resolve to an object. But found "null" instead.',
      ])
    })
  })

  test.describe('with the current url', () => {
    test('should reload the page', async ({ browser }) => {
      await openPage(browser, next, '/nav/self-reload')
      await expect(browser.locator('p').first()).toHaveText('COUNT: 0')

      await browser.locator('#self-reload-link').click()

      await expect(browser.locator('p').first()).toHaveText('COUNT: 1')
    })

    test('should always replace the state', async ({ browser }) => {
      await openPage(browser, next, '/nav')

      await browser.locator('#self-reload-link').click()
      await browser.locator('#self-reload-page').waitFor()
      await browser.locator('#self-reload-link').click()
      await browser.locator('#self-reload-link').click()

      // counts (page change + two clicks)
      await expect(browser.locator('p').first()).toHaveText('COUNT: 3')

      // Since we replace the state, back button would simply go us back to /nav
      await browser.back()
      await browser.locator('.nav-home').waitFor()
    })
  })

  test.describe('with URL objects', () => {
    test('should work with <Link/>', async ({ browser }) => {
      await openPage(browser, next, '/nav')
      await browser.locator('#query-string-link').click()
      await browser.locator('.nav-querystring').waitFor()
      await expect(browser.locator('p').first()).toHaveText('10')

      expect(await browser.url()).toBe(
        `http://localhost:${new URL(next.url).port}/nav/querystring/10#10`
      )
    })

    test('should work with "Router.push"', async ({ browser }) => {
      await openPage(browser, next, '/nav')
      await browser.locator('#query-string-button').click()
      await browser.locator('.nav-querystring').waitFor()
      await expect(browser.locator('p').first()).toHaveText('10')

      expect(await browser.url()).toBe(
        `http://localhost:${new URL(next.url).port}/nav/querystring/10#10`
      )
    })

    test('should work with the "replace" prop', async ({ browser }) => {
      await openPage(browser, next, '/nav')

      expect(await browser.evaluate('window.history.length')).toBe(2)

      // Navigation to /about using a replace link should maintain the url stack length
      await browser.locator('#about-replace-link').click()
      await browser.locator('.nav-about').waitFor()
      await expect(browser.locator('p').first()).toHaveText('This is the about page.')

      expect(await browser.evaluate('window.history.length')).toBe(2)

      // Going back to the home with a regular link will augment the history count
      await browser.locator('#home-link').click()
      await browser.locator('.nav-home').waitFor()

      expect(await browser.evaluate('window.history.length')).toBe(3)
    })

    test('should handle undefined in router.push', async ({ browser }) => {
      await openPage(browser, next, '/nav/query-params')
      await browser.locator('#click-me').click()
      const query = JSON.parse((await browser.locator('#query-value').textContent())!)
      expect(query).toEqual({
        param1: '',
        param2: '',
        param3: '',
        param4: '0',
        param5: 'false',
        param7: '',
        param8: '',
        param9: '',
        param10: '',
        param11: ['', '', '', '0', 'false', '', '', '', '', ''],
      })
    })
  })

  test.describe('with getInitialProp redirect', () => {
    test('should redirect the page via client side', async ({ browser }) => {
      await openPage(browser, next, '/nav')
      await browser.locator('#redirect-link').click()
      await browser.locator('.nav-about').waitFor()
      await expect(browser.locator('p').first()).toHaveText('This is the about page.')
    })

    test('should redirect the page when loading', async ({ browser }) => {
      await openPage(browser, next, '/nav/redirect')
      await browser.locator('.nav-about').waitFor()
      await expect(browser.locator('p').first()).toHaveText('This is the about page.')
    })
  })

  test.describe('with different types of urls', () => {
    test('should work with normal page', async ({ browser }) => {
      await openPage(browser, next, '/with-cdm')
      await expect(browser.locator('p').first()).toHaveText('ComponentDidMount executed on client.')
    })

    test('should work with dir/ page', async ({ browser }) => {
      await openPage(browser, next, '/nested-cdm')
      await expect(browser.locator('p').first()).toHaveText('ComponentDidMount executed on client.')
    })

    test('should not work with /index page', async ({ browser }) => {
      await openPage(browser, next, '/index')
      await expect(browser.locator('h1').first()).toHaveText('404')
      await expect(browser.locator('h2').first()).toHaveText('This page could not be found.')
    })

    test('should work with / page', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('p').first()).toHaveText('ComponentDidMount executed on client.')
    })
  })

  test.describe('with the HOC based router', () => {
    test('should navigate as expected', async ({ browser }) => {
      await openPage(browser, next, '/nav/with-hoc')

      await expect(browser.locator('#pathname')).toHaveText('Current path: /nav/with-hoc')
      await expect(browser.locator('#asPath')).toHaveText('Current asPath: /nav/with-hoc')

      await browser.locator('.nav-with-hoc a').click()
      await browser.locator('.nav-home').waitFor()
      await expect(browser.locator('p').first()).toHaveText('This is the home.')
    })
  })

  test.describe('runtime errors', () => {
    test('should show redbox when a client side error is thrown inside a component', async ({
      browser,
    }) => {
      const pageErrors: string[] = []
      await openPage(browser, next, '/error-inside-browser-page', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error) => {
            pageErrors.push(error.message)
          })
        },
      })
      await expect
        .poll(() => overlay(browser).getRedboxTotalErrorCount(), { timeout: 3_000 })
        .toBe(isReact18 ? 3 : 1)
      if (isReact18) {
        await expectRedbox(
          browser,
          `
         [
           {
             "description": "An Expected error occurred",
             "environmentLabel": null,
             "label": "Runtime Error",
             "source": "pages/error-inside-browser-page.js (5:13) @ ErrorInRenderPage.render
         > 5 |       throw new Error('An Expected error occurred')
             |             ^",
             "stack": [
               "ErrorInRenderPage.render pages/error-inside-browser-page.js (5:13)",
             ],
           },
           {
             "description": "An Expected error occurred",
             "environmentLabel": null,
             "label": "Runtime Error",
             "source": "pages/error-inside-browser-page.js (5:13) @ ErrorInRenderPage.render
         > 5 |       throw new Error('An Expected error occurred')
             |             ^",
             "stack": [
               "ErrorInRenderPage.render pages/error-inside-browser-page.js (5:13)",
             ],
           },
           {
             "description": "There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.",
             "environmentLabel": null,
             "label": "Recoverable Error",
             "source": null,
             "stack": [],
           },
         ]
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "An Expected error occurred",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "pages/error-inside-browser-page.js (5:13) @ ErrorInRenderPage.render
         > 5 |       throw new Error('An Expected error occurred')
             |             ^",
           "stack": [
             "ErrorInRenderPage.render pages/error-inside-browser-page.js (5:13)",
           ],
         }
        `
        )
      }
      expect(pageErrors).toEqual(
        isReact18
          ? [
              'An Expected error occurred',
              'An Expected error occurred',
              'There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.',
            ]
          : // TODO(veil): Should contain thrown error
            []
      )
    })

    test('should show redbox when a client side error is thrown outside a component', async ({
      browser,
    }) => {
      const pageErrors: string[] = []
      await openPage(browser, next, '/error-in-the-browser-global-scope', {
        beforePageLoad: (page) => {
          page.on('pageerror', (error) => {
            pageErrors.push(error.message)
          })
        },
      })

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
           {
             "description": "An Expected error occurred",
             "environmentLabel": null,
             "label": "Runtime Error",
             "source": "pages/error-in-the-browser-global-scope.js (2:9) @ module evaluation
           > 2 |   throw new Error('An Expected error occurred')
               |         ^",
             "stack": [
               "module evaluation pages/error-in-the-browser-global-scope.js (2:9)",
             ],
           }
          `
        )
      } else if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "An Expected error occurred",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "pages/error-in-the-browser-global-scope.js (2:9) @ eval
         > 2 |   throw new Error('An Expected error occurred')
             |         ^",
           "stack": [
             "eval pages/error-in-the-browser-global-scope.js (2:9)",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
           {
             "description": "An Expected error occurred",
             "environmentLabel": null,
             "label": "Runtime Error",
             "source": "pages/error-in-the-browser-global-scope.js (2:9) @ eval
           > 2 |   throw new Error('An Expected error occurred')
               |         ^",
             "stack": [
               "eval pages/error-in-the-browser-global-scope.js (2:9)",
               "<FIXME-next-dist-dir>",
             ],
           }
          `
        )
      }
      expect(pageErrors).toEqual(['An Expected error occurred'])
    })
  })

  test('should not error on module.exports + polyfills', async ({ browser }) => {
    await openPage(browser, next, '/read-only-object-error')
    await expect(browser.locator('body')).toHaveText('this is just a placeholder component')
  })

  test('should work on nested /index/index.js', async ({ browser }) => {
    await openPage(browser, next, '/nested-index/index')
    await expect(browser.locator('p').first()).toHaveText(
      'This is an index.js nested in an index/ folder.'
    )
  })

  test('should handle undefined prop in head client-side', async ({ browser }) => {
    await openPage(browser, next, '/head')
    const value = await browser.evaluate(
      `document.querySelector('meta[name="empty-content"]').hasAttribute('content')`
    )

    expect(value).toBe(false)
  })

  for (const bool of [true, false]) {
    test(`should handle boolean async prop in next/script client-side: ${bool}`, async ({
      browser,
    }) => {
      await openPage(browser, next, '/script')
      const value = await browser.evaluate(
        `document.querySelector('script[src="/test-async-${JSON.stringify(bool)}.js"]').async`
      )

      expect(value).toBe(bool)
    })
  }

  test('should only execute async and defer scripts with next/script once', async ({ browser }) => {
    await openPage(browser, next, '/script')

    await browser.locator('h1').waitFor()
    await setTimeout(2000)
    expect(Number(await browser.evaluate('window.__test_async_executions'))).toBe(1)
    expect(Number(await browser.evaluate('window.__test_defer_executions'))).toBe(1)
  })

  test('should emit routeChangeError on hash change cancel', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.evaluate(`(function() {
      window.routeErrors = []

      window.next.router.events.on('routeChangeError', function (err) {
        window.routeErrors.push(err)
      })
      window.next.router.push('#first')
      window.next.router.push('#second')
      window.next.router.push('#third')
      return null
    })()`)

    await expect
      .poll(() => browser.evaluate<number>('window.routeErrors.length'), { timeout: 30_000 })
      .toBeGreaterThan(0)
  })

  test('should navigate to paths relative to the current page', async ({ browser }) => {
    await openPage(browser, next, '/nav/relative')

    await browser.locator('a').first().click()

    await browser.locator('#relative-1').waitFor()
    await expect(browser.locator('body')).toHaveText(/On relative 1/)
    await browser.locator('a').first().click()

    await browser.locator('#relative-2').waitFor()
    await expect(browser.locator('body')).toHaveText(/On relative 2/)

    await browser.locator('button').first().click()
    await browser.locator('#relative').waitFor()
    await expect(browser.locator('body')).toHaveText(/On relative index/)
  })
})
