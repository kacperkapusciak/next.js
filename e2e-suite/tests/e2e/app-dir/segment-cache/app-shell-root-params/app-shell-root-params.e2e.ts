// Ported from test/e2e/app-dir/segment-cache/app-shell-root-params/app-shell-root-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { element } from '../../element.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

// The App Shell is keyed by root params so that a locale-aware (etc.) shell can
// still be reused across navigations. But a shell should only vary on the root
// params it actually reads — keying it on root params it never touches stores
// redundant copies and misses cache hits.
//
// This fixture's root layout reads only `lang`; `region` is a root param that
// is read only below the shell boundary. So the shell for
// /[lang]/[region]/posts varies on `lang` but is identical across `region`.
//
// The app uses Partial Prefetching, so revealing a link prefetches only the
// shared shell — no per-link Speculative prefetch. Each reveal is therefore
// exactly one shell prefetch (when the shell isn't already cached) or no
// requests at all. We pass `{ includeAppShellRequests: true }` so router-act
// asserts on App Shell requests (next-router-prefetch: '3') instead of ignoring
// them.
test.describe('App Shell varies only on the root params it reads', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/app-shell-root-params/app-shell-root-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped in dev (prefetching is disabled)', () => {})
    return
  }

  test('reuses the shell across an unread root param, but refetches across a read one', async ({
    browser,
  }) => {
    // Start on the one statically-generated route.
    await openPage(browser, next, '/en/us')
    const act = createRouterAct(livePage(), { includeAppShellRequests: true })

    // Prime the shared shell for /en/uk/posts. The shell render reads `lang`
    // ('en') but not `region`.
    const prefetchEnglishShell = () =>
      act(
        async () => {
          await (await element(browser, 'input[data-link-accordion="/en/uk/posts/1"]')).click()
        },
        { includes: 'Shell lang: en' }
      )

    if (isNextDeploy) {
      // The test refreshes before each prefetch to clear the client's cached
      // fallback. Deploy can serve generic segments while ISR generates a shell
      // for unprerendered root params. Next start generates that shell
      // blockingly.
      //
      // TODO: Consolidate on-demand shell generation between next start and
      // deploy. Decide whether both modes should block on the root-specific
      // shell or initially serve fallback segments.
      await expect(async () => {
        await browser.reload()
        await prefetchEnglishShell()
      }, 'wait for the English root-specific shell').toPass({ timeout: 10_000, intervals: [1_000] })
    } else {
      await prefetchEnglishShell()
    }

    // Reveal /en/gb/posts/1 — SAME lang, DIFFERENT region. The shell does not
    // read `region`, so the shell cached for /en/uk is reusable: this reveal
    // should prefetch nothing.
    await act(async () => {
      await (await element(browser, 'input[data-link-accordion="/en/gb/posts/1"]')).click()
    }, 'no-requests')

    // Reveal /fr/uk/posts/1 — DIFFERENT lang. The shell DOES read `lang`, so it
    // must NOT be reused: a fresh shell prefetch fires. This guards against
    // over-narrowing (dropping a root param the shell actually reads).
    await act(
      async () => {
        await (await element(browser, 'input[data-link-accordion="/fr/uk/posts/1"]')).click()
      },
      { includes: 'App shell for posts' }
    )
  })
})
