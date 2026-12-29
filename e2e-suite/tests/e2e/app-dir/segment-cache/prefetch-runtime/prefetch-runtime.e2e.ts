// Ported from test/e2e/app-dir/segment-cache/prefetch-runtime/prefetch-runtime.test.ts
import { test } from '@e2e-dev/web'
import { isNextDev } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { expectText } from '../element-text.util.ts'
import {
  registerCacheAndErrorTests,
  setupRuntimePrefetch,
} from '../prefetch-runtime-helpers.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('runtime prefetching', () => {
  const context = setupRuntimePrefetch(
    'test/e2e/app-dir/segment-cache/prefetch-runtime/prefetch-runtime.test.ts'
  )
  const { next } = context
  if (isNextDev) {
    test('is skipped', () => {})
    return
  }

  for (const { description, prefix } of [
    {
      description: 'in a page',
      prefix: 'in-page',
    },
    {
      description: 'in a private cache',
      prefix: 'in-private-cache',
    },
    {
      description: 'passed to a public cache',
      prefix: 'passed-to-public-cache',
    },
  ]) {
    test.describe(description, () => {
      test('includes dynamic params, but not dynamic content', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the link to trigger a runtime prefetch for one value of the dynamic param
        await act(async () => {
          const linkToggle = browser.locator(
            `input[data-link-accordion="/${prefix}/dynamic-params/123"]`
          )
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading dynamic params
          {
            includes: 'Param: 123',
            kind: 'runtime',
          },
          // Should not prefetch the dynamic content
          {
            includes: 'Dynamic content',
            block: 'reject',
          },
        ])

        // Reveal the link to trigger a runtime prefetch for a different value of the dynamic param
        await act(async () => {
          const linkToggle = browser.locator(
            `input[data-link-accordion="/${prefix}/dynamic-params/456"]`
          )
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading dynamic params
          {
            includes: 'Param: 456',
            kind: 'runtime',
          },
          // Should not prefetch the dynamic content
          {
            includes: 'Dynamic content',
            block: 'reject',
          },
        ])

        // Navigate to the page
        await act(async () => {
          await act(
            async () => {
              await browser.locator(`a[href="/${prefix}/dynamic-params/123"]`).click()
            },
            {
              // Temporarily block the navigation request.
              // The runtime-prefetched parts of the tree should be visible before it finishes.
              includes: 'Dynamic content',
              block: true,
            }
          )
          await expectText(browser, '#param-value', 'Param: 123')
        })
        // After navigating, we should see both the parts that we prefetched and dynamic content.
        await expectText(browser, '#param-value', 'Param: 123')
        await expectText(browser, '#dynamic-content', 'Dynamic content')

        await browser.back()

        // Navigate to the other page
        await act(async () => {
          await act(
            async () => {
              await browser.locator(`a[href="/${prefix}/dynamic-params/456"]`).click()
            },
            {
              // Temporarily block the navigation request.
              // The runtime-prefetched parts of the tree should be visible before it finishes.
              includes: 'Dynamic content',
              block: true,
            }
          )
          await expectText(browser, '#param-value', 'Param: 456')
        })
        // After navigating, we should see both the parts that we prefetched and dynamic content.
        await expectText(browser, '#param-value', 'Param: 456')
        await expectText(browser, '#dynamic-content', 'Dynamic content')
      })

      test('includes root params, but not dynamic content', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/with-root-param/en', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the link to trigger a runtime prefetch for one value of the root param
        await act(async () => {
          const linkToggle = browser.locator(
            `input[data-link-accordion="/with-root-param/en/${prefix}/root-params"]`
          )
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading root params
          // Shell
          {
            includes: 'Lang: en',
            kind: 'runtime',
          },
          // Prefetch
          {
            includes: 'Lang (in prefetch): en',
            kind: 'runtime',
          },
          // Should not prefetch the dynamic content
          {
            includes: 'Dynamic content',
            block: 'reject',
          },
        ])

        // TODO(runtime-ppr) - visiting root params that weren't in generateStaticParams errors when deployed
        if (!isNextDeploy) {
          // Reveal the link to trigger a runtime prefetch for a different value of the root param
          await act(async () => {
            const linkToggle = browser.locator(
              `input[data-link-accordion="/with-root-param/de/${prefix}/root-params"]`
            )
            await linkToggle.waitFor({ timeout: 5_000 })
            await linkToggle.click()
          }, [
            // Should allow reading root params
            // Shell
            {
              includes: 'Lang: de',
              kind: 'runtime',
            },
            // Prefetch
            {
              includes: 'Lang (in prefetch): de',
              kind: 'runtime',
            },
            // Should not prefetch the dynamic content
            {
              includes: 'Dynamic content',
              block: 'reject',
            },
          ])
        }

        // Navigate to the first page
        await act(async () => {
          await act(
            async () => {
              await browser.locator(`a[href="/with-root-param/en/${prefix}/root-params"]`).click()
            },
            {
              // Temporarily block the navigation request.
              // The runtime-prefetched parts of the tree should be visible before it finishes.
              includes: 'Dynamic content',
              block: true,
            }
          )
          await expectText(browser, '#root-param-value', 'Lang: en')
        })
        // After navigating, we should see both the parts that we prefetched and dynamic content.
        await expectText(browser, '#root-param-value', 'Lang: en')
        await expectText(browser, '#dynamic-content', 'Dynamic content')

        // TODO(runtime-ppr) - visiting root params that weren't in generateStaticParams errors when deployed
        if (!isNextDeploy) {
          await browser.back()

          // Navigate to the other page
          await act(async () => {
            await act(
              async () => {
                await browser.locator(`a[href="/with-root-param/de/${prefix}/root-params"]`).click()
              },
              {
                // Temporarily block the navigation request.
                // The runtime-prefetched parts of the tree should be visible before it finishes.
                includes: 'Dynamic content',
                block: true,
              }
            )
            await expectText(browser, '#root-param-value', 'Lang: de')
          })
          // After navigating, we should see both the parts that we prefetched and dynamic content.
          await expectText(browser, '#root-param-value', 'Lang: de')
          await expectText(browser, '#dynamic-content', 'Dynamic content')
        }
      })

      test('includes search params, but not dynamic content', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the link to trigger a runtime prefetch for one value of the search param
        await act(async () => {
          const linkToggle = browser.locator(
            `input[data-link-accordion="/${prefix}/search-params?searchParam=123"]`
          )
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading search params
          // Shell
          {
            includes: 'This page uses search params',
            kind: 'runtime',
          },
          // Prefetch
          {
            includes: 'Search param: 123',
            kind: 'runtime',
          },
          // Should not prefetch the dynamic content
          {
            includes: 'Dynamic content',
            block: 'reject',
          },
        ])

        // Reveal the link to trigger a runtime prefetch for a different value of the search param
        await act(async () => {
          const linkToggle = browser.locator(
            `input[data-link-accordion="/${prefix}/search-params?searchParam=456"]`
          )
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading search params
          {
            includes: 'Search param: 456',
            kind: 'runtime',
          },
          // Should not prefetch the dynamic content
          {
            includes: 'Dynamic content',
            block: 'reject',
          },
        ])

        // Navigate to the page
        await act(async () => {
          await act(
            async () => {
              await browser.locator(`a[href="/${prefix}/search-params?searchParam=123"]`).click()
            },
            {
              // Temporarily block the navigation request.
              // The runtime-prefetched parts of the tree should be visible before it finishes.
              includes: 'Dynamic content',
              block: true,
            }
          )
          await expectText(browser, '#search-param-value', 'Search param: 123')
        })
        // After navigating, we should see both the parts that we prefetched and dynamic content.
        await expectText(browser, '#search-param-value', 'Search param: 123')
        await expectText(browser, '#dynamic-content', 'Dynamic content')

        await browser.back()

        // Navigate to the other page
        await act(
          async () => {
            await browser.locator(`a[href="/${prefix}/search-params?searchParam=456"]`).click()
          },
          {
            // Now the dynamic content should be fetched
            includes: 'Dynamic content',
          }
        )
        await expectText(browser, '#search-param-value', 'Search param: 456')
        await expectText(browser, '#dynamic-content', 'Dynamic content')
      })

      test('includes headers, but not dynamic content', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the link to trigger a runtime prefetch for one value of the search param
        await act(async () => {
          const linkToggle = browser.locator(`input[data-link-accordion="/${prefix}/headers"]`)
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading headers
          // Shell
          {
            includes: 'Header: present',
            kind: 'runtime',
          },
          // Prefetch
          {
            includes: 'Header: present',
            kind: 'runtime',
          },
          // Should not prefetch the dynamic content
          {
            includes: 'Dynamic content',
            block: 'reject',
          },
        ])

        // Navigate to the page
        await act(async () => {
          await act(
            async () => {
              await browser.locator(`a[href="/${prefix}/headers"]`).click()
            },
            {
              // Temporarily block the navigation request.
              // The runtime-prefetched parts of the tree should be visible before it finishes.
              includes: 'Dynamic content',
              block: true,
            }
          )
          await expectText(browser, '#header-value', 'Header: present')
        })
        // After navigating, we should see both the parts that we prefetched and dynamic content.
        await expectText(browser, '#header-value', 'Header: present')
        await expectText(browser, '#dynamic-content', 'Dynamic content')
      })

      test('includes cookies, but not dynamic content', async ({ browser }) => {
        const cookiePath = `/${prefix}/cookies`
        let page!: LivePage
        await openPage(browser, next, '/cookie-hub', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        await browser.setCookies([{ url: next.url, name: 'testCookie', value: 'initialValue' }])

        // Reveal the link to trigger a runtime prefetch for the initial cookie value
        await act(async () => {
          const linkToggle = browser.locator(`input[data-link-accordion="${cookiePath}"]`)
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading cookies
          // Shell
          {
            includes: 'Cookie: initialValue',
            kind: 'runtime',
          },
          // Prefetch
          {
            includes: 'Cookie: initialValue',
            kind: 'runtime',
          },
          // Should not prefetch the dynamic content
          {
            includes: 'Dynamic content',
            block: 'reject',
          },
        ])

        // Navigate to the page
        await act(async () => {
          await act(
            async () => {
              await browser.locator(`a[href="${cookiePath}"]`).click()
            },
            {
              // Temporarily block the navigation request.
              // The runtime-prefetched parts of the tree should be visible before it finishes.
              includes: 'Dynamic content',
              block: true,
            }
          )
          await expectText(browser, '#cookie-value', 'Cookie: initialValue')
        })
        // After navigating, we should see both the parts that we prefetched and dynamic content.
        await expectText(browser, '#cookie-value', 'Cookie: initialValue')
        await expectText(browser, '#dynamic-content', 'Dynamic content')

        // Update the cookie via a server action.
        // This should cause the client cache to be dropped,
        // so the page should get prefetched again when the link becomes visible
        await browser.locator('input[name="cookie"]').pressSequentially('updatedValue')
        await act(async () => {
          await browser.locator('[type="submit"]').click()
        })
        await browser
          .locator('#cookie-value')
          .filter({ hasText: 'Cookie: updatedValue' })
          .waitFor({ timeout: 60_000 })

        // Navigate to a fresh hub so the cookie link starts hidden.
        await act(async () => {
          await browser.locator('header a[href="/"]').click()
        })

        await act(async () => {
          const linkToggle = browser.locator(`input[data-link-accordion="${cookiePath}"]`).first()
          await linkToggle.waitFor({ timeout: 5_000 })
          // Revalidation can defer prefetching. Wait for the request to start
          // before letting act settle the refreshed prefetch responses.
          await Promise.all([
            browser.waitForRequest(
              (request) => request.method === 'GET' && new URL(request.url).pathname === cookiePath,
              { timeout: 60_000 }
            ),
            linkToggle.click(),
          ])
        }, [
          { includes: 'Cookie: updatedValue', kind: 'runtime' },
          { includes: 'Cookie: updatedValue', kind: 'runtime' },
          { includes: 'Dynamic content', block: 'reject' },
        ])

        // Navigate to the page
        await act(async () => {
          await act(
            async () => {
              await browser.locator(`a[href="${cookiePath}"]`).first().click()
            },
            {
              includes: 'Dynamic content',
              block: true,
            }
          )
          await expectText(browser, '#cookie-value', 'Cookie: updatedValue')
        })

        await expectText(browser, '#cookie-value', 'Cookie: updatedValue')
        await expectText(browser, '#dynamic-content', 'Dynamic content')
      })

      test('can completely prefetch a page that uses cookies and no uncached IO', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        await browser.setCookies([{ url: next.url, name: 'testCookie', value: 'initialValue' }])

        // Reveal the link.
        // We won't actually perform a runtime prefetch, because the request is
        // satisfied by the app shell.
        await act(async () => {
          const linkToggle = browser.locator(`input[data-link-accordion="/${prefix}/cookies-only"]`)
          await linkToggle.waitFor({ timeout: 5_000 })
          await linkToggle.click()
        }, [
          // Should allow reading cookies in the app shell
          // Shell
          {
            includes: 'Cookie: initialValue',
            kind: 'runtime',
          },
        ])

        // Navigate to the page.
        await act(
          async () => {
            await browser.locator(`a[href="/${prefix}/cookies-only"]`).click()
          },
          // The page doesn't use any other IO, so we prefetched it completely, and shouldn't issue any more requests.
          'no-requests'
        )
        await expectText(browser, '#cookie-value', 'Cookie: initialValue')
      })
    })
  }

  // Keep deploy exclusions keyed to the original test file.
  if (isNextDeploy) registerCacheAndErrorTests(context)
})
