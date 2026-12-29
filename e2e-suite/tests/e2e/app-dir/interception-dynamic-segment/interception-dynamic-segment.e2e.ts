// Ported from test/e2e/app-dir/interception-dynamic-segment/interception-dynamic-segment.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

// The old helpers wait 5 s for the element, then `retry` rereads its text for 3 s.
async function expectText(browser: Browser, selector: string, text: string | RegExp) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  await expect(element).toContainText(text, { timeout: 3_000 })
}

async function expectExactText(browser: Browser, selector: string, text: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  await expect(element).toHaveText(text, { timeout: 3_000 })
}

test.describe('interception-dynamic-segment', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/interception-dynamic-segment/interception-dynamic-segment.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  /**
   * Returns true if the given href should already be opened. This allows us to
   * condition on whether to expect any additional network requests.
   */
  async function isAccordionClosed(browser: Browser, href: string): Promise<boolean> {
    const selector = `[data-testid="link-accordion"][data-href="${href}"]`

    // Check if the button is already open
    return await browser.locator(`${selector} button`).isVisible()
  }

  /**
   * Helper to navigate via the LinkAccordion component.
   * Scrolls to the accordion, opens it, and clicks the link.
   */
  async function navigate(browser: Browser, href: string) {
    const selector = `[data-testid="link-accordion"][data-href="${href}"]`

    // Find and scroll to accordion
    const accordion = browser.locator(selector)
    await accordion.waitFor({ timeout: 5_000 })
    await accordion.scrollIntoView()

    // Click the "Open" button, it may already be open, so we don't need to
    // click it again.
    if (await isAccordionClosed(browser, href)) {
      await browser.locator(`${selector} button`).click()
    }

    // Click the actual link
    await browser.locator(`${selector} a`).click()
  }

  /**
   * Create a browser with router act that will FAIL if any 404s occur during navigation.
   * This is critical because if a 404 occurs, the client will perform MPA navigation
   * (full page reload) which still successfully navigates, hiding the bug.
   */
  async function openWithRouterAct(browser: Browser, url: string) {
    let act!: RouterAct
    await openPage(browser, next, url, {
      beforePageLoad(page) {
        // DON'T use allowErrorStatusCodes - we want 404s to fail the test
        act = createRouterAct(page)
      },
    })

    return act
  }

  test('should work when interception route is paired with a dynamic segment', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await navigate(browser, '/foo/1')
    await waitForIdleNetwork()

    await expectText(browser, '#modal', 'intercepted')

    await browser.reload()
    await waitForIdleNetwork()

    await expectText(browser, '#modal', 'catch-all')
    await expectText(browser, '#children', 'not intercepted')
  })

  test('should intercept consistently with back/forward navigation', async ({ browser }) => {
    // Test that the fix works with browser back/forward navigation
    await openPage(browser, next, '/')

    // Navigate with interception
    await navigate(browser, '/foo/1')
    await waitForIdleNetwork()

    await expectText(browser, '#modal', 'intercepted')

    // Go back to root
    await browser.back()
    await waitForIdleNetwork()

    await expect.poll(() => browser.url(), { timeout: 3000 }).toContain('/')

    // Go forward - should show intercepted version
    await browser.forward()
    await waitForIdleNetwork()

    await expectText(browser, '#modal', 'intercepted')
  })

  test('should intercept multiple times from root', async ({ browser }) => {
    // Test that repeated interception from root works
    await openPage(browser, next, '/')

    for (let i = 0; i < 2; i++) {
      await navigate(browser, '/foo/1')
      await waitForIdleNetwork()

      await expectText(browser, '#modal', 'intercepted')

      await browser.back()
      await waitForIdleNetwork()

      await expect.poll(() => browser.url(), { timeout: 3000 }).toMatch(/\/$/)
    }
  })

  if (!isNextDev) {
    test('should correctly prerender segments with generateStaticParams', async () => {
      expect(await next.get<string>('cliOutput')).toContain('/generate-static-params/a')
      const res = await fetch(next.url + '/generate-static-params/a')
      expect(res.status).toBe(200)
      expect(res.headers.get('x-nextjs-cache')).toBe('HIT')
    })

    test('should prerender a dynamic intercepted route', async () => {
      const cliOutput = await next.get<string>('cliOutput')
      if (process.env.__NEXT_CACHE_COMPONENTS === 'true') {
        expect(cliOutput).toContain('/(.)[username]/[id]')
        expect(cliOutput).toContain('/(.)john/[id]')
      }

      expect(cliOutput).toContain('/(.)john/1')
      expect(cliOutput).not.toContain('/john/1')
    })
  }

  if (isNextDev) {
    test('should retain named host slots for an interception catch-all in development', async ({
      browser,
    }) => {
      const act = await openWithRouterAct(browser, '/named-host')

      await browser.locator('#retained-counter').click()

      await act(async () => {
        await navigate(browser, '/named-host/named-catchall-target/photo')
      })

      await expectExactText(
        browser,
        '#named-host-catchall-modal',
        'Intercepted named catch-all target'
      )
      await expectText(browser, '#named-host-content', 'Named content slot')
      await expectText(browser, '#named-host-secondary', 'Named secondary slot without a default')
      await expectExactText(browser, '#named-host-canonical', 'Named canonical slot')
      await expectExactText(browser, '#retained-counter', 'Retained count: 1')
    })
  }

  if (!isNextDev) {
    /**
     * Test Case Validation: Ensure NO 404s occur during interception navigation
     * These tests validate the fix for default.tsx injection with parallel routes.
     * Using createRouterAct WITHOUT allowErrorStatusCodes ensures that any 404
     * response will fail the test, preventing the bug where MPA navigation masks 404s.
     */
    test.describe('Default.tsx injection validation (no 404s allowed)', () => {
      /**
       * Test Case: Dynamic segment interception route [username]/[id]
       * Validates that intercepted routes with dynamic segments don't return 404
       */
      test('should not render a 404 for the intercepted route with dynamic segments', async ({
        browser,
      }) => {
        const act = await openWithRouterAct(browser, '/')

        await act(async () => {
          await navigate(browser, '/foo/1')
        })

        await expectText(browser, '#modal', 'intercepted')
      })
      /**
       * Test Case 1a: Simple interception page (no parallel routes)
       * Structure: @modal/(.)simple-page/page.tsx
       * Expected: Should work WITHOUT null default logic
       * Reason: No parallel routes = no implicit layout = no children slot
       */
      test('should navigate to /simple-page without 404 (no parallel routes)', async ({
        browser,
      }) => {
        const act = await openWithRouterAct(browser, '/')

        await act(async () => {
          await navigate(browser, '/simple-page')
        })

        await expectText(browser, '#modal h3', 'Simple interception page')
      })

      /**
       * Test Case 1b: Has page.tsx at interception level
       * Structure: @modal/(.)has-page/page.tsx
       * Expected: Should work WITHOUT default.tsx
       * Reason: page.tsx fills the children slot
       */
      test('should navigate to /has-page without 404 (page fills children)', async ({
        browser,
      }) => {
        const act = await openWithRouterAct(browser, '/')

        await act(async () => {
          await navigate(browser, '/has-page')
        })

        await expectText(browser, '#modal h3', 'TEST CASE 1')
      })

      /**
       * Test Case 2: No parallel routes (nested page)
       * Structure: @modal/(.)no-parallel-routes/deeper/page.tsx
       * Expected: Should work WITHOUT default.tsx at parent level
       * Reason: No parallel routes exist, so no implicit layout
       */
      test('should navigate to /no-parallel-routes/deeper without 404', async ({ browser }) => {
        const act = await openWithRouterAct(browser, '/')

        await act(async () => {
          await navigate(browser, '/no-parallel-routes/deeper')
        })

        await expectText(browser, '#modal h3', 'TEST CASE 2')
      })

      /**
       * Test Case 3: Has both @sidebar AND page.tsx
       * Structure: @modal/(.)has-both/page.tsx + @sidebar/page.tsx
       * Expected: Should work WITHOUT default.tsx
       * Reason: page.tsx fills children slot, even though @sidebar creates implicit layout
       */
      test('should navigate to /has-both without 404 (has both @sidebar and page)', async ({
        browser,
      }) => {
        const act = await openWithRouterAct(browser, '/')

        await act(async () => {
          await navigate(browser, '/has-both')
        })

        await expectText(browser, '#modal h3', 'TEST CASE 3')
      })

      test('should retain named host slots instead of rendering their defaults', async ({
        browser,
      }) => {
        const act = await openWithRouterAct(browser, '/named-host')

        await browser.locator('#retained-counter').click()

        await act(async () => {
          await navigate(browser, '/named-target')
        })

        await expectText(browser, '#named-host-modal', 'Intercepted named target')
        await expectText(browser, '#named-host-content', 'Named content slot')
        await expectText(browser, '#named-host-secondary', 'Named secondary slot without a default')
        await expectExactText(browser, '#retained-counter', 'Retained count: 1')

        await browser.reload()

        await expectExactText(browser, '#canonical-named-target', 'Canonical named target')
        expect(await browser.locator('#named-host').isVisible()).toBe(false)
      })

      test('should retain named host slots for an interception catch-all', async ({ browser }) => {
        const act = await openWithRouterAct(browser, '/named-host')

        await browser.locator('#retained-counter').click()

        await act(async () => {
          await navigate(browser, '/named-host/named-catchall-target/photo')
        })

        await expectExactText(
          browser,
          '#named-host-catchall-modal',
          'Intercepted named catch-all target'
        )
        await expectText(browser, '#named-host-content', 'Named content slot')
        await expectText(browser, '#named-host-secondary', 'Named secondary slot without a default')
        await expectExactText(browser, '#named-host-canonical', 'Named canonical slot')
        await expectExactText(browser, '#retained-counter', 'Retained count: 1')
      })

      test('should send and render a real default for a newly entered slot owner', async ({
        browser,
      }) => {
        const act = await openWithRouterAct(browser, '/')

        await act(async () => {
          await navigate(browser, '/real-default')
        })

        await expectExactText(browser, '#real-default-page', 'Real default page')
        await expectExactText(browser, '#real-default-panel', 'Real default panel')
      })

      /**
       * Test Case 4: Has named slots but NO page.tsx (THE KEY BUG CASE)
       * Structure: @modal/(.)test-nested has route targets only under the
       * direct @sidebar and @panel slots, but NO ordinary route branch.
       * Expected: Should work WITHOUT an explicit children default.
       * Reason: The intercepted layout only declares named slots, so explicit
       * children detection should not synthesize a missing slot. Its real
       * @panel default still renders because this is a newly entered owner,
       * not a retained sibling at the interception host.
       *
       * The outer children subtree, including client state, remains mounted
       * because its host slot is represented by the interception retain marker.
       *
       * This must remain a controlled client-navigation test. Without omitting
       * the undeclared children slot:
       * 1. Its synthesized default calls notFound().
       * 2. The server returns a 404 response for the soft navigation.
       * 3. The client router falls back to an MPA navigation.
       * 4. The hard navigation can succeed, hiding the broken soft response.
       *
       * createRouterAct rejects the 404 before the fallback can hide it. The
       * retained counter remaining at 1 also proves that no MPA reload occurred.
       */
      test('should omit undeclared children and preserve parent state', async ({ browser }) => {
        const act = await openWithRouterAct(browser, '/')

        await browser.locator('#retained-counter').click()
        await expectExactText(browser, '#retained-counter', 'Retained count: 1')

        await act(async () => {
          await navigate(browser, '/test-nested')
        })

        await browser.locator('#modal').first().waitFor({ timeout: 5_000 })
        await expect(async () => {
          // Modal should show intercepted content
          const modalContent = await browser.locator('#modal').first().textContent()
          expect(modalContent).toContain('Intercepted test-nested sidebar')
          expect(modalContent).toContain('Intercepted panel default')
        }).toPass({ timeout: 3_000 })
        expect(await browser.locator('#unexpected-children-slot').isVisible()).toBe(false)

        await browser.locator('#children').first().waitFor({ timeout: 5_000 })
        await expect(async () => {
          // Children slot should still show original page (/)
          const childrenContent = await browser.locator('#children').first().textContent()
          expect(childrenContent).toContain('CHILDREN SLOT')
          expect(await browser.locator('#retained-counter').textContent()).toBe('Retained count: 1')
        }).toPass({ timeout: 3_000 })
      })

      /**
       * Test Case 4b: Navigate deeper within intercepted route with parallel routes
       * This validates that navigating to the deeper page directly (from home) works
       */
      test('should navigate to /test-nested/deeper without 404', async ({ browser }) => {
        const act = await openWithRouterAct(browser, '/')

        // Navigate directly to the deeper page from home
        await act(async () => {
          await navigate(browser, '/test-nested/deeper')
        })

        await expectText(browser, '#modal', 'deeper')
      })

      test('should navigate to /regular-route/deeper without 404 (has page)', async ({
        browser,
      }) => {
        // Navigate directly via URL to avoid potential link click issues
        await openPage(browser, next, '/regular-route/deeper')

        await browser.locator('body').waitFor({ timeout: 5_000 })
        await expect(async () => {
          // Since this is NOT an interception route, we should see the actual page content
          // The page should render in the main content area, not in a modal
          const bodyText = await browser.locator('body').textContent()
          expect(bodyText).toContain('Regular route without default.tsx')
          expect(bodyText).toContain('deeper/page.tsx')
        }).toPass({ timeout: 3_000 })
      })

      /**
       * Explicit layout test: Verify behavior with layout.tsx but no parallel routes
       */
      test('should navigate to /explicit-layout/deeper without 404', async ({ browser }) => {
        const act = await openWithRouterAct(browser, '/')

        await act(async () => {
          await navigate(browser, '/explicit-layout/deeper')
        })

        await browser.locator('#modal').first().waitFor({ timeout: 5_000 })
        await expect(async () => {
          const modalContent = await browser.locator('#modal').first().textContent()
          expect(modalContent).toContain('Explicit layout')
          expect(modalContent).toContain('Deeper page under explicit layout')
        }).toPass({ timeout: 3_000 })
      })

      /**
       * Repeated navigation test: Validate __DEFAULT__ marker handling is consistent
       * Uses act() to ensure navigation requests return 200 (not 404). Each forward
       * navigation triggers an RSC request (even if cached), while back navigation
       * uses browser history without network requests.
       */
      test('should handle repeated interceptions without 404', async ({ browser }) => {
        const act = await openWithRouterAct(browser, '/')

        for (let i = 0; i < 3; i++) {
          const isAccordionOpen = i > 0

          expect(await isAccordionClosed(browser, '/test-nested')).toBe(!isAccordionOpen)

          // Forward navigation: triggers RSC request (validates no 404)
          await act(
            async () => {
              await navigate(browser, '/test-nested')
            },
            !isAccordionOpen ? undefined : 'no-requests'
          )

          await expectText(browser, '#modal', 'Intercepted test-nested sidebar')

          // Back navigation: uses browser history, no network request
          await act(async () => {
            await browser.back()
          }, 'no-requests')

          await expect.poll(() => browser.url(), { timeout: 3000 }).toMatch(/\/$/)
        }
      })

      /**
       * Cross-interception navigation
       */
      test('should navigate between different interception routes without 404', async ({
        browser,
      }) => {
        const act = await openWithRouterAct(browser, '/')

        // First interception
        await act(async () => {
          await navigate(browser, '/test-nested')
        })

        await expectText(browser, '#modal', 'Intercepted test-nested sidebar')

        // Second interception
        await act(async () => {
          await navigate(browser, '/has-both')
        })

        await expectText(browser, '#modal', 'TEST CASE 3')
      })
    })
  }
})
