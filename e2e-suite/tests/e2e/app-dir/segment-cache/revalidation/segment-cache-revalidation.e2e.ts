// Ported from test/e2e/app-dir/segment-cache/revalidation/segment-cache-revalidation.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { loadRepoHelper } from '../../../../../support/overlay.ts'

const { createTestDataServer } = await loadRepoHelper<
  typeof import('../../../../../../test/lib/test-data-service/writer.ts')
>('test/lib/test-data-service/writer.ts')
const { createTestLog } =
  await loadRepoHelper<typeof import('../../../../../../test/lib/test-log.ts')>(
    'test/lib/test-log.ts'
  )
const { findPort } = await loadRepoHelper<
  typeof import('../../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

/** `innerHTML()` of an element, once it is visible. */
async function readInnerHTML(browser: Browser, selector: string) {
  await browser.locator(selector).waitFor({ timeout: 5_000 })
  return browser.evaluate((target: string) => document.querySelector(target)!.innerHTML, selector)
}

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('segment cache (revalidation)', () => {
  // Deploy mode exclusion: This suite starts and mutates a process-local test
  // data server.
  if (isNextDev || isNextDeploy) {
    test('disabled in development / deployment', () => {})
    return
  }

  let port = -1
  let server: ReturnType<typeof createTestDataServer> | undefined
  let dataVersions = new Map<string, number>()
  let TestLog = createTestLog()

  // Read when the app starts, after `beforeAll` has filled it in.
  const env: Record<string, string> = {}
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/revalidation/segment-cache-revalidation.test.ts',
    setup: { env },
  })

  test.beforeAll(async () => {
    port = await findPort()
    server = createTestDataServer(async (key, res) => {
      const currentVersion = dataVersions.get(key)

      // Increment the version number each time to track how often the
      // server renders.
      const nextVersion = currentVersion === undefined ? 1 : currentVersion + 1
      dataVersions.set(key, nextVersion)

      // Append the version number to the response
      const response = `${key} [${nextVersion}]`
      TestLog.log('REQUEST: ' + key)
      res.resolve(response)
    })
    server.listen(port)

    env.TEST_DATA_SERVICE_URL = `http://localhost:${port}`
    await next.start()
  })

  test.beforeEach(async () => {
    dataVersions = new Map()
    TestLog = createTestLog()
  })

  test.afterAll(async () => {
    server?.close()
    await next.stop()
  })

  async function withPausedClock(browser: Browser, fn: () => Promise<void>) {
    // Freeze `Date.now()` with `setFixedTime` before `pauseAt` so real-time
    // ticks between the two IPC calls cannot advance the clock past `now`
    // ("Cannot fast-forward to the past"), then restore advancing time while
    // keeping timers paused. Always resume in `finally` because `browser.clock`
    // is scoped to the shared BrowserContext across tests in this file.
    const now = Date.now()
    await browser.clock.setFixedTime(now)
    await browser.clock.pauseAt(now)
    await browser.clock.setSystemTime(now)
    try {
      await fn()
    } finally {
      await browser.clock.resume()
    }
  }

  test('evict client cache when Server Action calls revalidatePath', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    const linkVisibilityToggle = browser.locator('input[data-link-accordion="/greeting"]')
    await linkVisibilityToggle.waitFor({ timeout: 5_000 })

    // Reveal the link the target page to trigger a prefetch
    await act(
      async () => {
        await linkVisibilityToggle.click()
      },
      {
        includes: 'random-greeting',
      }
    )

    // Install and pause fake timers — freezes the 300ms cooldown setTimeout
    await withPausedClock(browser, async () => {
      // Perform an action that calls revalidatePath. This should cause the
      // corresponding entry to be evicted from the client cache, and a new
      // prefetch to be requested.
      await act(async () => {
        const revalidateByPath = browser.locator('#revalidate-by-path')
        await revalidateByPath.waitFor({ timeout: 5_000 })
        await revalidateByPath.click()
      })

      // Advance past cooldown inside act() to intercept the re-prefetch
      await act(
        async () => {
          await browser.clock.fastForward(300)
        },
        {
          includes: 'random-greeting [1]',
        }
      )
      TestLog.assert(['REQUEST: random-greeting'])

      // Navigate to the target page.
      await act(async () => {
        const link = browser.locator('a[href="/greeting"]').first()
        await link.waitFor({ timeout: 5_000 })
        await link.click()
        // Navigation should finish immedately because the page is
        // fully prefetched.
        expect(await readInnerHTML(browser, '#greeting')).toBe('random-greeting [1]')
      }, 'no-requests')
    })
  })

  test('refetch visible Form components after cache is revalidated', async ({ browser }) => {
    // This is the same as the previous test, but for forms. Since the
    // prefetching implementation is shared between Link and Form, we don't
    // bother to test every feature using both Link and Form; this test should
    // be sufficient.
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    const formVisibilityToggle = browser.locator('input[data-form-accordion="/greeting"]')
    await formVisibilityToggle.waitFor({ timeout: 5_000 })

    // Reveal the form that points to the target page to trigger a prefetch
    await act(
      async () => {
        await formVisibilityToggle.click()
      },
      {
        includes: 'random-greeting',
      }
    )

    // Install and pause fake timers — freezes the 300ms cooldown setTimeout
    await withPausedClock(browser, async () => {
      // Perform an action that calls revalidatePath. This should cause the
      // corresponding entry to be evicted from the client cache, and a new
      // prefetch to be requested.
      await act(async () => {
        const revalidateByPath = browser.locator('#revalidate-by-path')
        await revalidateByPath.waitFor({ timeout: 5_000 })
        await revalidateByPath.click()
      })

      // Advance past cooldown inside act() to intercept the re-prefetch
      await act(
        async () => {
          await browser.clock.fastForward(300)
        },
        {
          includes: 'random-greeting [1]',
        }
      )
      TestLog.assert(['REQUEST: random-greeting'])

      // Navigate to the target page.
      await act(async () => {
        const button = browser.locator('form[action="/greeting"] button')
        await button.waitFor({ timeout: 5_000 })
        await button.click()
        // Navigation should finish immedately because the page is
        // fully prefetched.
        expect(await readInnerHTML(browser, '#greeting')).toBe('random-greeting [1]')
      }, 'no-requests')
    })
  })

  test('call router.prefetch(..., {onInvalidate}) after cache is revalidated', async ({
    browser,
  }) => {
    // This is the similar to the previous tests, but uses a custom Link
    // implementation that calls router.prefetch manually. It demonstrates it's
    // possible to simulate the revalidating behavior of Link using the manual
    // prefetch API.
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    const linkVisibilityToggle = browser.locator(
      'input[data-manual-prefetch-link-accordion="/greeting"]'
    )
    await linkVisibilityToggle.waitFor({ timeout: 5_000 })

    // Reveal the link that points to the target page to trigger a prefetch
    await act(
      async () => {
        await linkVisibilityToggle.click()
      },
      {
        includes: 'random-greeting',
      }
    )

    // Install and pause fake timers — freezes the 300ms cooldown setTimeout
    await withPausedClock(browser, async () => {
      // Perform an action that calls revalidatePath. This should cause the
      // corresponding entry to be evicted from the client cache, and a new
      // prefetch to be requested.
      await act(async () => {
        const revalidateByPath = browser.locator('#revalidate-by-path')
        await revalidateByPath.waitFor({ timeout: 5_000 })
        await revalidateByPath.click()
      })

      // Advance past cooldown inside act() to intercept the re-prefetch
      await act(
        async () => {
          await browser.clock.fastForward(300)
        },
        {
          includes: 'random-greeting [1]',
        }
      )
      TestLog.assert(['REQUEST: random-greeting'])

      // Navigate to the target page.
      await act(async () => {
        const link = browser.locator('a[href="/greeting"]').first()
        await link.waitFor({ timeout: 5_000 })
        await link.click()
        // Navigation should finish immedately because the page is
        // fully prefetched.
        expect(await readInnerHTML(browser, '#greeting')).toBe('random-greeting [1]')
      }, 'no-requests')
    })
  })

  test('evict client cache when Server Action calls revalidateTag', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    const linkVisibilityToggle = browser.locator('input[data-link-accordion="/greeting"]')
    await linkVisibilityToggle.waitFor({ timeout: 5_000 })

    // Reveal the link the target page to trigger a prefetch.
    await act(
      async () => {
        await linkVisibilityToggle.click()
      },
      {
        includes: 'random-greeting',
      }
    )

    // Install and pause fake timers — freezes the 300ms cooldown setTimeout
    await withPausedClock(browser, async () => {
      await act(async () => {
        await browser.locator('#revalidate-by-tag').click()
      })

      // Advance past cooldown inside act() to intercept the re-prefetch
      await act(
        async () => {
          await browser.clock.fastForward(300)
        },
        {
          includes: 'random-greeting [1]',
        }
      )
      TestLog.assert(['REQUEST: random-greeting'])

      // Navigate to the target page.
      await act(async () => {
        const link = browser.locator('a[href="/greeting"]').first()
        await link.waitFor({ timeout: 5_000 })
        await link.click()
        // Navigation should finish immedately because the page is
        // fully prefetched.
        expect(await readInnerHTML(browser, '#greeting')).toBe('random-greeting [1]')
      }, 'no-requests')
    })
  })

  test('re-fetch visible links after a navigation, if needed', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/refetch-on-new-base-tree/a', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    const linkALinkVisibilityToggle = browser.locator(
      'input[data-link-accordion="/refetch-on-new-base-tree/a"]'
    )
    await linkALinkVisibilityToggle.waitFor({ timeout: 5_000 })
    const linkBLinkVisibilityToggle = browser.locator(
      'input[data-link-accordion="/refetch-on-new-base-tree/b"]'
    )
    await linkBLinkVisibilityToggle.waitFor({ timeout: 5_000 })

    // Reveal the links to trigger prefetches
    await act(async () => {
      await linkALinkVisibilityToggle.click()
      await linkBLinkVisibilityToggle.click()
    }, [
      // Page B's content should have been prefetched
      {
        includes: 'Page B content',
      },
      // Page A's content should not be prefetched because we're already on that
      // page. Even a full prefetch only fetches the delta between the current
      // route and the target route.
      {
        includes: 'Page A content',
        block: 'reject',
      },
    ])

    // Navigate to page B
    await act(
      async () => {
        const link = browser.locator('a[href="/refetch-on-new-base-tree/b"]')
        await link.waitFor({ timeout: 5_000 })
        await link.click()
        expect(await readInnerHTML(browser, '#page-b-content')).toBe('Page B content')
      },
      // The link for page A is re-prefetched again, even though it's an
      // existing link, because the delta between the current route and the
      // target route has changed.
      //
      // This time, the response does include the content for page A.
      //
      // TODO: The request is actually skipped entirely because <Link
      // prefetch={true} /> now reads from the bfcache before issuing a prefetch
      // request, which wasn't true before the test was written. I'm leaving
      // the test here for now, though, since we may want to re-write it in
      // terms of runtime prefetching at some point. There's other coverage of
      // this behavior though so it might be fine to just remove the whole test.
      // {
      //   includes: 'Page A content',
      // }
      'no-requests'
    )

    // Navigate to page A
    await act(
      async () => {
        const link = browser.locator('a[href="/refetch-on-new-base-tree/a"]')
        await link.waitFor({ timeout: 5_000 })
        await link.click()
        expect(await readInnerHTML(browser, '#page-a-content')).toBe('Page A content')
      },
      // There should be no new requests because everything is fully prefetched.
      'no-requests'
    )
  })

  test('delay re-prefetch after revalidation to allow CDN propagation', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    const linkVisibilityToggle = browser.locator('input[data-link-accordion="/greeting"]')
    await linkVisibilityToggle.waitFor({ timeout: 5_000 })

    // Reveal the link the target page to trigger a prefetch
    await act(
      async () => {
        await linkVisibilityToggle.click()
      },
      {
        includes: 'random-greeting',
      }
    )

    // Install and pause fake timers so the 300ms cooldown setTimeout in the
    // browser is frozen until we explicitly advance the clock.
    await withPausedClock(browser, async () => {
      // Perform an action that calls revalidatePath. This triggers a 300ms
      // cooldown before any new prefetch requests can be made.
      await act(async () => {
        const revalidateByPath = browser.locator('#revalidate-by-path')
        await revalidateByPath.waitFor({ timeout: 5_000 })
        await revalidateByPath.click()
      })

      // The cooldown timer is frozen, so no prefetch should have occurred.
      TestLog.assert([])

      // Advance partway through the cooldown — still no prefetch.
      await browser.clock.fastForward(150)
      TestLog.assert([])

      // Advance past the cooldown (300ms total). This fires the cooldown
      // callback, which triggers a re-prefetch. Use act() to intercept
      // the prefetch request and ensure the response is fully delivered
      // to the browser.
      await act(
        async () => {
          await browser.clock.fastForward(150)
        },
        {
          includes: 'random-greeting [1]',
        }
      )
      TestLog.assert(['REQUEST: random-greeting'])

      // Navigate to the target page.
      await act(async () => {
        const link = browser.locator('a[href="/greeting"]').first()
        await link.waitFor({ timeout: 5_000 })
        await link.click()
        // Navigation should finish immediately because the page is
        // fully prefetched.
        expect(await readInnerHTML(browser, '#greeting')).toBe('random-greeting [1]')
      }, 'no-requests')
    })
  })
})
