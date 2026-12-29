// Ported from test/e2e/app-dir/optimistic-routing/optimistic-routing.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

/**
 * Optimistic Routing Tests
 *
 * These tests verify that route prediction works correctly. The key behavior
 * being tested is that after learning a route pattern from one URL, navigating
 * to a different URL with the same pattern should show the loading state
 * instantly - without waiting for a tree prefetch.
 *
 * The testing strategy uses the fact that loading boundaries are cached and
 * can be reused across different param values. If route prediction works:
 * 1. We predict the route structure without a tree prefetch
 * 2. We know there's a loading boundary from the predicted structure
 * 3. The loading boundary segment is already cached
 * 4. The loading UI appears instantly with the new param value
 *
 * We use RouterAct and assert on the loading state inside the act scope,
 * where network responses haven't reached the client yet.
 */

/**
 * Reads the rendered route history from the page and returns an array of
 * {url, params} objects representing every route state the app rendered.
 */
async function getRenderedRouteHistory(
  browser: Browser
): Promise<Array<{ url: string; params: Record<string, unknown> }>> {
  const el = browser.locator('#rendered-route-history').first()
  await el.waitFor({ timeout: 5_000 })
  const attr = await el.getAttribute('data-history')
  return JSON.parse(attr!).map((h: string) => JSON.parse(h))
}

test.describe(
  'optimistic-routing',
  { skip: isNextDev && 'route prediction is only used in production builds' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/optimistic-routing/optimistic-routing.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('basic dynamic route prediction: shows loading state instantly for unprefetched route', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Reveal and prefetch the first blog post link.
      // This learns the /blog/[slug] route pattern and caches the loading boundary.
      const revealPost1 = browser.locator('input[data-link-accordion="/blog/post-1"]').first()
      await revealPost1.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealPost1.click({ timeout: 5_000 })
        },
        {
          // Wait for prefetch to complete by matching loading boundary text in response
          includes: 'Loading',
        }
      )

      // Step 2: Reveal the second link and navigate to it.
      // This link has prefetch={false} to test route prediction - we want to
      // confirm the loading state appears instantly WITHOUT any prefetch.
      await act(async () => {
        const revealPost2 = browser.locator('input[data-link-accordion="/blog/post-2"]').first()
        await revealPost2.waitFor({ timeout: 5_000 })
        await revealPost2.click({ timeout: 5_000 })
      }, 'no-requests') // Assert: prefetch={false} means no requests on reveal

      const linkPost2 = browser.locator('a[href="/blog/post-2"]').first()
      await linkPost2.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkPost2.click({ timeout: 5_000 })

        // Assert inside the act scope - at this point, network responses haven't
        // reached the client yet. If the loading state is visible, it proves
        // route prediction worked.
        const loadingMessage = browser.locator('#loading-message').first()
        await loadingMessage.waitFor({ timeout: 5_000 })
        await expect(loadingMessage).toHaveText('Loading post-2...')
      })

      // Step 3: After act completes, verify the full page eventually loads
      const postTitle = browser.locator('#post-title').first()
      await postTitle.waitFor({ timeout: 15_000 })
      await expect(postTitle).toHaveText('Blog Post: post-2')
    })

    test('nested dynamic routes: predicts through multiple dynamic segments', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Reveal and prefetch the first product link.
      // This learns the /products/[category]/[id] route pattern.
      const revealProduct1 = browser
        .locator('input[data-link-accordion="/products/electronics/phone-1"]')
        .first()
      await revealProduct1.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealProduct1.click({ timeout: 5_000 })
        },
        {
          includes: 'Loading',
        }
      )

      // Step 2: Navigate to a different product with different category AND id.
      // This link has prefetch={false} to test route prediction - we want to
      // confirm the loading state appears instantly WITHOUT any prefetch.
      await act(async () => {
        const revealProduct2 = browser
          .locator('input[data-link-accordion="/products/clothing/shirt-1"]')
          .first()
        await revealProduct2.waitFor({ timeout: 5_000 })
        await revealProduct2.click({ timeout: 5_000 })
      }, 'no-requests') // Assert: prefetch={false} means no requests on reveal

      const linkProduct2 = browser.locator('a[href="/products/clothing/shirt-1"]').first()
      await linkProduct2.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkProduct2.click({ timeout: 5_000 })

        // Both category and id should be predicted correctly
        const loadingMessage = browser.locator('#loading-message').first()
        await loadingMessage.waitFor({ timeout: 5_000 })
        await expect(loadingMessage).toHaveText('Loading clothing/shirt-1...')
      })

      // Verify final page content
      const productTitle = browser.locator('#product-title').first()
      await productTitle.waitFor({ timeout: 15_000 })
      await expect(productTitle).toHaveText('Product: clothing/shirt-1')
    })

    test('optional catch-all: predicts from index to path with segments', async ({ browser }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Prefetch /docs (index route, no slug segments)
      const revealDocsIndex = browser.locator('input[data-link-accordion="/docs"]').first()
      await revealDocsIndex.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealDocsIndex.click({ timeout: 5_000 })
        },
        {
          includes: 'Loading',
        }
      )

      // Step 2: Navigate to /docs/intro (one segment)
      const revealDocsIntro = browser.locator('input[data-link-accordion="/docs/intro"]').first()
      await revealDocsIntro.waitFor({ timeout: 5_000 })
      await revealDocsIntro.click({ timeout: 5_000 })

      const linkDocsIntro = browser.locator('a[href="/docs/intro"]').first()
      await linkDocsIntro.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkDocsIntro.click({ timeout: 5_000 })

        const loadingMessage = browser.locator('#loading-message').first()
        await loadingMessage.waitFor({ timeout: 5_000 })
        await expect(loadingMessage).toHaveText('Loading docs intro...')
      })

      const docsTitle = browser.locator('#docs-title').first()
      await docsTitle.waitFor({ timeout: 15_000 })
      await expect(docsTitle).toHaveText('Docs: intro')
    })

    test('optional catch-all: predicts between paths with different segment counts', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Prefetch /docs/intro (one segment)
      const revealDocsIntro = browser.locator('input[data-link-accordion="/docs/intro"]').first()
      await revealDocsIntro.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealDocsIntro.click({ timeout: 5_000 })
        },
        {
          includes: 'Loading',
        }
      )

      // Step 2: Navigate to /docs/guide/getting-started (two segments).
      // This link has prefetch={false} to test route prediction - we want to
      // confirm the loading state appears instantly WITHOUT any prefetch.
      await act(async () => {
        const revealDocsGuide = browser
          .locator('input[data-link-accordion="/docs/guide/getting-started"]')
          .first()
        await revealDocsGuide.waitFor({ timeout: 5_000 })
        await revealDocsGuide.click({ timeout: 5_000 })
      }, 'no-requests') // Assert: prefetch={false} means no requests on reveal

      const linkDocsGuide = browser.locator('a[href="/docs/guide/getting-started"]').first()
      await linkDocsGuide.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkDocsGuide.click({ timeout: 5_000 })

        const loadingMessage = browser.locator('#loading-message').first()
        await loadingMessage.waitFor({ timeout: 5_000 })
        await expect(loadingMessage).toHaveText('Loading docs guide/getting-started...')
      })

      const docsTitle = browser.locator('#docs-title').first()
      await docsTitle.waitFor({ timeout: 15_000 })
      await expect(docsTitle).toHaveText('Docs: guide/getting-started')
    })

    test('required catch-all: predicts between paths with different segment counts', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Prefetch /files/documents/report.pdf (three segments)
      const revealFiles1 = browser
        .locator('input[data-link-accordion="/files/documents/report.pdf"]')
        .first()
      await revealFiles1.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealFiles1.click({ timeout: 5_000 })
        },
        {
          includes: 'Loading',
        }
      )

      // Step 2: Navigate to /files/a/b/c/d (four segments).
      // This link has prefetch={false} to test route prediction - we want to
      // confirm the loading state appears instantly WITHOUT any prefetch.
      await act(async () => {
        const revealFiles2 = browser.locator('input[data-link-accordion="/files/a/b/c/d"]').first()
        await revealFiles2.waitFor({ timeout: 5_000 })
        await revealFiles2.click({ timeout: 5_000 })
      }, 'no-requests') // Assert: prefetch={false} means no requests on reveal

      const linkFiles2 = browser.locator('a[href="/files/a/b/c/d"]').first()
      await linkFiles2.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkFiles2.click({ timeout: 5_000 })

        const loadingMessage = browser.locator('#loading-message').first()
        await loadingMessage.waitFor({ timeout: 5_000 })
        await expect(loadingMessage).toHaveText('Loading file a/b/c/d...')
      })

      const filesTitle = browser.locator('#files-title').first()
      await filesTitle.waitFor({ timeout: 15_000 })
      await expect(filesTitle).toHaveText('File: a/b/c/d')
    })

    test('static sibling detection: does not incorrectly match static route to dynamic pattern', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Prefetch /blog/post-1 to learn the /blog/[slug] pattern.
      // This also learns that /blog/featured is a static sibling.
      const revealPost1 = browser.locator('input[data-link-accordion="/blog/post-1"]').first()
      await revealPost1.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealPost1.click({ timeout: 5_000 })
        },
        {
          includes: 'Loading',
        }
      )

      // Step 2: Navigate to /blog/featured (static sibling).
      // This link has prefetch={false} - route prediction should NOT apply because
      // /blog/featured is recognized as a static sibling of /blog/[slug].
      await act(async () => {
        const revealFeatured = browser
          .locator('input[data-link-accordion="/blog/featured"]')
          .first()
        await revealFeatured.waitFor({ timeout: 5_000 })
        await revealFeatured.click({ timeout: 5_000 })
      }, 'no-requests') // Assert: prefetch={false} means no requests on reveal

      const linkFeatured = browser.locator('a[href="/blog/featured"]').first()
      await linkFeatured.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkFeatured.click({ timeout: 5_000 })

        // The loading message should NOT be visible because:
        // 1. /blog/featured is recognized as a static sibling
        // 2. Route prediction doesn't apply
        // 3. We need to wait for server response
        const loadingMessage = await browser
          .locator('#loading-message')
          .first()
          .waitFor({ timeout: 5_000 })
          .then(
            () => 'visible',
            () => null
          )
        expect(loadingMessage).toBeNull()
      })

      // After navigation completes, we should see the featured page
      const featuredTitle = browser.locator('#featured-title').first()
      await featuredTitle.waitFor({ timeout: 15_000 })
      await expect(featuredTitle).toHaveText('Featured Blog Post')
    })

    test('rewrite detection: detects dynamic rewrite when URL does not match route structure', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Navigate to /rewritten/first.
      // This URL is rewritten by proxy to /actual/first.
      // Because the URL path part ("rewritten") doesn't match the route segment
      // ("actual"), the route is marked as having a dynamic rewrite.
      await act(async () => {
        const revealFirst = browser.locator('input[data-link-accordion="/rewritten/first"]').first()
        await revealFirst.waitFor({ timeout: 5_000 })
        await revealFirst.click({ timeout: 5_000 })
        const linkFirst = browser.locator('a[href="/rewritten/first"]').first()
        await linkFirst.waitFor({ timeout: 5_000 })
        await linkFirst.click({ timeout: 5_000 })
      })

      // Wait for navigation to complete
      await browser.locator('#actual-page').first().waitFor({ timeout: 5_000 })

      // Step 2: Navigate forward to /hub. We use a hub page rather than
      // browser.back() so that the previously-revealed /rewritten/first
      // accordion can't be re-mounted from BFCache and trigger an
      // uncontrolled prefetch outside any `act` scope. See
      // .claude/skills/router-act/SKILL.md.
      await act(async () => {
        const revealHub = browser.locator('input[data-link-accordion="/hub"]').first()
        await revealHub.waitFor({ timeout: 5_000 })
        await revealHub.click({ timeout: 5_000 })
        const linkHub = browser.locator('a[href="/hub"]').first()
        await linkHub.waitFor({ timeout: 5_000 })
        await linkHub.click({ timeout: 5_000 })
      })
      await browser.locator('#hub-content').first().waitFor({ timeout: 5_000 })

      // Step 3: From /hub, reveal /rewritten/second. This link has
      // prefetch={false}. Even though /rewritten/first was visited in
      // step 1, that response was marked as a dynamic rewrite, so the
      // router must not reuse it as a prediction for /rewritten/second —
      // meaning no prefetch should fire on reveal.
      await act(async () => {
        const revealSecond = browser
          .locator('input[data-link-accordion="/rewritten/second"]')
          .first()
        await revealSecond.waitFor({ timeout: 5_000 })
        await revealSecond.click({ timeout: 5_000 })
      }, 'no-requests') // Assert: prefetch={false} means no requests on reveal

      const linkSecond = browser.locator('a[href="/rewritten/second"]').first()
      await linkSecond.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkSecond.click({ timeout: 5_000 })
      })

      // Wait for navigation to complete
      await browser.locator('#actual-page').first().waitFor({ timeout: 5_000 })

      // Verify using rendered route history that no wrong params were rendered.
      // If the router had reused step 1's response as a prediction, we'd see
      // "first" briefly flash before "second".
      expect(await getRenderedRouteHistory(browser)).toEqual([
        { url: '/', params: {} },
        { url: '/rewritten/first', params: { slug: 'first' } },
        { url: '/hub', params: {} },
        // Should go directly to "second" with no intermediate wrong params
        { url: '/rewritten/second', params: { slug: 'second' } },
      ])
    })

    test('rewrite detection (prefetch): detects mispredicted prefetch when a shape-preserving rewrite changes the params', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Prefetch /products/electronics/phone-1 to learn the
      // /products/[category]/[id] pattern. This URL is not rewritten, so the
      // pattern can be used for prediction.
      const revealProduct1 = browser
        .locator('input[data-link-accordion="/products/electronics/phone-1"]')
        .first()
      await revealProduct1.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealProduct1.click({ timeout: 5_000 })
        },
        {
          includes: 'Loading',
        }
      )

      // Step 2: Reveal /products/promo/gadget (prefetch={true}). The URL
      // matches the learned pattern, so the client predicts the route with
      // category="promo". But the proxy rewrites this URL to
      // /products/sale/gadget — shape-preserving, so undetectable at learn
      // time. The prefetch response must reveal the mismatch; the client marks
      // the pattern and re-prefetches using server resolution.
      await act(async () => {
        const revealPromo = browser
          .locator('input[data-link-accordion="/products/promo/gadget"]')
          .first()
        await revealPromo.waitFor({ timeout: 5_000 })
        await revealPromo.click({ timeout: 5_000 })
      })

      // Step 3: Navigate. The page must render the server's params
      // (category="sale") with no intermediate render of the mispredicted
      // params (category="promo").
      const linkPromo = browser.locator('a[href="/products/promo/gadget"]').first()
      await linkPromo.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkPromo.click({ timeout: 5_000 })
      })

      const productTitle = browser.locator('#product-title').first()
      await productTitle.waitFor({ timeout: 5_000 })
      await expect(productTitle).toHaveText('Product: sale/gadget')

      // If the router had rendered the mispredicted route tree, we'd see an
      // entry with category "promo" before the corrected one.
      expect(await getRenderedRouteHistory(browser)).toEqual([
        { url: '/', params: {} },
        {
          url: '/products/promo/gadget',
          params: { category: 'sale', id: 'gadget' },
        },
      ])
    })

    test('rewrite detection (search params): does not use cached pattern when search params cause different rewrite', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Navigate to /search-rewrite?v=alpha
      // This is rewritten by proxy to /rewrite-target?content=alpha
      // The page is fully static, displaying the content param.
      await act(async () => {
        const revealAlpha = browser
          .locator('input[data-link-accordion="/search-rewrite?v=alpha"]')
          .first()
        await revealAlpha.waitFor({ timeout: 5_000 })
        await revealAlpha.click({ timeout: 5_000 })
        const linkAlpha = browser.locator('a[href="/search-rewrite?v=alpha"]').first()
        await linkAlpha.waitFor({ timeout: 5_000 })
        await linkAlpha.click({ timeout: 5_000 })
      })

      // Wait for navigation and verify we see "alpha"
      const contentAlpha = browser.locator('#rewrite-content').first()
      await contentAlpha.waitFor({ timeout: 5_000 })
      expect(await contentAlpha.getAttribute('data-content')).toBe('alpha')

      // Step 2: Navigate forward to /hub instead of using browser.back() to
      // avoid BFCache restoring previously-opened accordions and triggering
      // uncontrolled prefetches. See .claude/skills/router-act/SKILL.md.
      await act(async () => {
        const revealHub = browser.locator('input[data-link-accordion="/hub"]').first()
        await revealHub.waitFor({ timeout: 5_000 })
        await revealHub.click({ timeout: 5_000 })
        const linkHub = browser.locator('a[href="/hub"]').first()
        await linkHub.waitFor({ timeout: 5_000 })
        await linkHub.click({ timeout: 5_000 })
      })
      await browser.locator('#hub-content').first().waitFor({ timeout: 5_000 })

      // Step 3: From /hub, reveal /search-rewrite?v=beta.
      // This link has prefetch={false} - if the router had reused step 1's
      // response as a prediction, we'd see "alpha" instead of "beta" because
      // the static page would be served from cache.
      await act(async () => {
        const revealBeta = browser
          .locator('input[data-link-accordion="/search-rewrite?v=beta"]')
          .first()
        await revealBeta.waitFor({ timeout: 5_000 })
        await revealBeta.click({ timeout: 5_000 })
      }, 'no-requests') // Assert: prefetch={false} means no requests on reveal

      const linkBeta = browser.locator('a[href="/search-rewrite?v=beta"]').first()
      await linkBeta.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkBeta.click({ timeout: 5_000 })
      })

      // Verify we see "beta", not "alpha".
      // If this shows "alpha", the router incorrectly reused step 1's
      // response as a prediction for /search-rewrite?v=beta.
      const contentBeta = browser.locator('#rewrite-content').first()
      await contentBeta.waitFor({ timeout: 5_000 })
      expect(await contentBeta.getAttribute('data-content')).toBe('beta')
    })

    test('static route with catch-all sibling: does not match sub-route against catch-all', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page)
        },
      })

      // Step 1: Prefetch /dashboard/anything/here to learn the catch-all pattern
      // at the "dashboard" trie level.
      const revealCatchAll = browser
        .locator('input[data-link-accordion="/dashboard/anything/here"]')
        .first()
      await revealCatchAll.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealCatchAll.click({ timeout: 5_000 })
        },
        {
          includes: 'Loading',
        }
      )

      // Step 2: Prefetch /dashboard/settings to populate the static child
      // "settings" in the trie at the "dashboard" level. At this point the
      // trie knows about the settings page but not its children (like profile).
      const revealSettings = browser
        .locator('input[data-link-accordion="/dashboard/settings"]')
        .first()
      await revealSettings.waitFor({ timeout: 5_000 })
      await act(
        async () => {
          await revealSettings.click({ timeout: 5_000 })
        },
        {
          includes: 'Loading',
        }
      )

      // Step 3: Navigate to /dashboard/settings/profile (prefetch={false}).
      // The static child "settings" matches at the dashboard level, but its
      // subtree doesn't yet know about "profile". The matcher should treat the
      // static match as authoritative and bail out to server resolution rather
      // than falling through to the catch-all sibling.
      await act(async () => {
        const revealProfile = browser
          .locator('input[data-link-accordion="/dashboard/settings/profile"]')
          .first()
        await revealProfile.waitFor({ timeout: 5_000 })
        await revealProfile.click({ timeout: 5_000 })
      }, 'no-requests')

      const linkProfile = browser.locator('a[href="/dashboard/settings/profile"]').first()
      await linkProfile.waitFor({ timeout: 5_000 })
      await act(async () => {
        await linkProfile.click({ timeout: 5_000 })
      })

      // Verify the profile page renders correctly after server resolution.
      const profileTitle = browser.locator('#profile-title').first()
      await profileTitle.waitFor({ timeout: 5_000 })
      await expect(profileTitle).toHaveText('Profile Settings')

      // Verify the route history doesn't contain any catch-all param entries.
      // If the matcher incorrectly fell through to the catch-all, we'd see
      // an entry with catchall=["settings","profile"].
      expect(await getRenderedRouteHistory(browser)).toEqual([
        { url: '/', params: {} },
        { url: '/dashboard/settings/profile', params: {} },
      ])
    })
  }
)
