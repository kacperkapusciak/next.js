// Ported from test/e2e/app-dir/actions-discarded-navigation-revert/actions-discarded-navigation-revert.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

const stampRender = async (browser: Browser) => {
  await browser.locator('#stamp').waitFor({ timeout: 5_000 })
  return browser.locator('#stamp').getAttribute('data-render')
}

test.describe('discarded action settling while a navigation is pending (#86151)', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/actions-discarded-navigation-revert/actions-discarded-navigation-revert.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Navigating while a server action is in flight discards that action:
  // its result is never applied. These tests cover the window where the
  // discarded action's response arrives while the navigation is still
  // ongoing. The navigation must not be reverted, and later actions must
  // not run until it finishes — if one ran earlier, it would see the
  // pre-navigation page and undo the navigation.
  async function interleave(
    browser: Browser,
    dispatchButton: string,
    options?: { allowErrorStatusCodes: number[] }
  ) {
    await openPage(browser, next, '/adr')
    const act = createRouterAct(livePage(), options)

    // data-render counts how many times the client received new data for
    // the root layout. Navigations preserve the root layout, so it only
    // changes when the router refreshes.
    const initialRender = await stampRender(browser)

    await act(
      async () => {
        // Start server action A. Its response is withheld, so it stays in
        // flight throughout this scope.
        await act(async () => {
          await browser.locator(`#${dispatchButton}`).click()
        }, 'block')

        // Start server action B. Actions run one at a time, so B waits for
        // A and no request is issued yet.
        await act(async () => {
          await browser.locator('#dispatch-b').click()
        }, 'no-requests')

        // Navigate before A or B finished. This discards A. The navigation
        // response is withheld too, so the navigation is still ongoing when
        // A's response arrives below.
        await act(
          async () => {
            await browser.locator('#go-dest').click()
          },
          { includes: 'Destination page', block: true }
        )

        // Exiting this scope delivers the withheld responses in the same
        // order: first A's, mid-navigation — the moment under test — then
        // the navigation's. Only then may B run.
      },
      // B ran and completed.
      { includes: 'b-result' }
    )

    // B completing means all three operations have settled.
    await browser.locator('#status-b[data-status="b-result"]').waitFor({ timeout: 10_000 })

    // If B ran too early, it saw the pre-navigation page — but that is not
    // necessarily visible yet. Running one more action makes it visible:
    // with the bug, the URL flips back to "/adr" here instead of staying
    // on /adr/dest.
    await act(
      async () => {
        await browser.locator('#dispatch-c').click()
      },
      { includes: 'c-result' }
    )
    await browser.locator('#status-c[data-status="c-result"]').waitFor({ timeout: 10_000 })

    expect(new URL(await browser.url()).pathname).toBe('/adr/dest')
    await browser.locator('#dest').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#dest')).toHaveText('Destination page')

    return { initialRender }
  }

  test('keeps the navigation when the discarded action resolves', async ({ browser }) => {
    const { initialRender } = await interleave(browser, 'dispatch-resolve')

    // The discarded action didn't revalidate anything, so there must be
    // no refresh.
    expect(await stampRender(browser)).toBe(initialRender)
  })

  // Same scenario, but the discarded action fails. Failure is handled
  // separately from success, so cover both.
  test('keeps the navigation when the discarded action rejects', async ({ browser }) => {
    const { initialRender } = await interleave(browser, 'dispatch-reject', {
      // A server action that throws responds with a 500.
      allowErrorStatusCodes: [500],
    })

    await browser.locator('#status-a[data-status="rejected"]').waitFor({ timeout: 10_000 })
    expect(await stampRender(browser)).toBe(initialRender)
  })

  // An action can also be dispatched *while* the navigation is ongoing.
  // It must run once the navigation finishes. (At one point it never ran:
  // its caller never settled, and the router stopped applying updates
  // entirely — the URL never even changed to the navigation target.)
  test('runs an action dispatched during the navigation once it finishes', async ({ browser }) => {
    await openPage(browser, next, '/adr')
    const act = createRouterAct(livePage())

    await act(
      async () => {
        // Start server action A. Its response is withheld, so it stays in
        // flight throughout this scope.
        await act(async () => {
          await browser.locator('#dispatch-resolve').click()
        }, 'block')

        // Navigate before A finished. This discards A. The navigation
        // response is withheld too, so the navigation is still ongoing
        // when B is dispatched below.
        await act(
          async () => {
            await browser.locator('#go-dest').click()
          },
          { includes: 'Destination page', block: true }
        )

        // Dispatch server action B while the navigation is ongoing. It
        // must wait for the navigation, so no request is issued yet.
        await act(async () => {
          await browser.locator('#dispatch-b').click()
        }, 'no-requests')
      },
      // B ran once the withheld responses were delivered.
      { includes: 'b-result' }
    )

    await browser.locator('#status-b[data-status="b-result"]').waitFor({ timeout: 10_000 })
    expect(new URL(await browser.url()).pathname).toBe('/adr/dest')
    await browser.locator('#dest').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#dest')).toHaveText('Destination page')
  })

  // An action queued behind the navigation runs after it — but running is
  // not enough: the state it produces must also render. B revalidates here,
  // so its settlement must repaint the layout stamp without any
  // further interaction.
  test('renders the state produced by an action that settles after the navigation', async ({
    browser,
  }) => {
    await openPage(browser, next, '/adr')
    const act = createRouterAct(livePage())

    const initialRender = await stampRender(browser)

    await act(
      async () => {
        // Start server action A. Its response is withheld, so it stays in
        // flight throughout this scope.
        await act(async () => {
          await browser.locator('#dispatch-resolve').click()
        }, 'block')

        // Start server action B, which revalidates. It queues behind A.
        await act(async () => {
          await browser.locator('#dispatch-b-revalidate').click()
        }, 'no-requests')

        // Navigate before A or B finished. This discards A. The navigation
        // response is withheld too.
        await act(
          async () => {
            await browser.locator('#go-dest').click()
          },
          { includes: 'Destination page', block: true }
        )
      },
      // B ran after the navigation and returned its result.
      { includes: 'revalidated' }
    )

    await browser.locator('#status-b[data-status="revalidated"]').waitFor({ timeout: 10_000 })

    // B revalidated, so the layout stamp it produced must render.
    await browser
      .locator(`#stamp:not([data-render="${initialRender}"])`)
      .waitFor({ timeout: 10_000 })
    expect(new URL(await browser.url()).pathname).toBe('/adr/dest')
    await browser.locator('#dest').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#dest')).toHaveText('Destination page')
  })

  test('defers the refresh from a discarded revalidating action until the queue drains', async ({
    browser,
  }) => {
    const { initialRender } = await interleave(browser, 'dispatch-revalidate')

    // The discarded action revalidated, so a refresh must still happen —
    // after everything else, and without undoing the navigation.
    await browser
      .locator(`#stamp:not([data-render="${initialRender}"])`)
      .waitFor({ timeout: 10_000 })
    expect(new URL(await browser.url()).pathname).toBe('/adr/dest')
    await browser.locator('#dest').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#dest')).toHaveText('Destination page')
  })
})
