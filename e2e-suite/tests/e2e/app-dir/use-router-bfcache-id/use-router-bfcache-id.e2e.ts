// Ported from test/e2e/app-dir/use-router-bfcache-id/use-router-bfcache-id.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

test.describe('use-router-bfcache-id', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-router-bfcache-id/use-router-bfcache-id.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function setup(browser: Browser, initialPath: string) {
    await openPage(browser, next, initialPath)
    return createRouterAct(livePage())
  }

  async function typeInto(browser: Browser, selector: string, text: string) {
    const input = browser.locator(selector).first()
    // The input streams in hidden, inside a boundary that React has yet to reveal.
    await input.waitFor({ timeout: 5_000 })
    await input.pressSequentially(text)
  }

  test('preserves leaf form state on browser back navigation', async ({ browser }) => {
    const act = await setup(browser, '/x/1')
    await typeInto(browser, '[data-testid="leaf-input"]', 'hello')

    await act(async () => {
      await browser.locator('input[data-link-accordion="/x/2"]').first().click()
      await browser.locator('a[href="/x/2"]').first().click()
    })

    await browser.back()
    await expect(browser.locator('[data-testid="pathname"]').first()).toHaveText('/x/1')
    await expect(browser.locator('[data-testid="leaf-input"]').first()).toHaveValue('hello')
  })

  test('resets leaf form state when re-entering a route via fresh push', async ({ browser }) => {
    const act = await setup(browser, '/x/1')
    await typeInto(browser, '[data-testid="leaf-input"]', 'hello')

    await act(async () => {
      await browser.locator('input[data-link-accordion="/x/2"]').first().click()
      await browser.locator('a[href="/x/2"]').first().click()
    })

    // Navigate back to /x/1 via a fresh push (not the browser back button).
    await act(async () => {
      await browser.locator('input[data-link-accordion="/x/1"]').first().click()
      await browser.locator('a[href="/x/1"]').first().click()
    })

    await expect(browser.locator('[data-testid="leaf-input"]').first()).toHaveValue('')
  })

  test('preserves shared layout state across sibling leaf navigations', async ({ browser }) => {
    const act = await setup(browser, '/x/1')
    await typeInto(browser, '[data-testid="layout-input"]', 'layout')

    await act(async () => {
      await browser.locator('input[data-link-accordion="/x/2"]').first().click()
      await browser.locator('a[href="/x/2"]').first().click()
    })

    // The [group] layout is shared across /x/1 and /x/2, so its form state
    // survives the leaf navigation.
    await expect(browser.locator('[data-testid="layout-input"]').first()).toHaveValue('layout')
  })

  test('resets shared layout state when navigating across groups', async ({ browser }) => {
    const act = await setup(browser, '/x/1')
    await typeInto(browser, '[data-testid="layout-input"]', 'layout')

    await act(async () => {
      await browser.locator('input[data-link-accordion="/y/1"]').first().click()
      await browser.locator('a[href="/y/1"]').first().click()
    })

    // /y/1 and /x/1 don't share the [group] layout — the form is mounted
    // fresh and its state is reset.
    await expect(browser.locator('[data-testid="layout-input"]').first()).toHaveValue('')
  })

  test('preserves form state across search-param navigation', async ({ browser }) => {
    const act = await setup(browser, '/x/1')
    await typeInto(browser, '[data-testid="leaf-input"]', 'hello')

    await act(async () => {
      await browser.locator('input[data-link-accordion="/x/1?q=2"]').first().click()
      await browser.locator('a[href="/x/1?q=2"]').first().click()
    })

    await browser
      .locator('[data-testid="search"][data-value="q=2"]')
      .first()
      .waitFor({ timeout: 5_000 })
    await expect(browser.locator('[data-testid="leaf-input"]').first()).toHaveValue('hello')
  })

  test.each([
    ['regular dynamic', '/ko/@alice'],
    ['catch-all dynamic', '/catchall/@alice/nested%2Fvalue'],
  ])(
    'preserves form state across query-only replace with an encoded %s parameter',
    async (_paramType, initialPath, { browser }) => {
      const act = await setup(browser, initialPath)
      await typeInto(browser, '[data-testid="leaf-input"]', 'hello')
      const initialBFCacheId = (await browser
        .locator('[data-testid="bfcache-id"]')
        .first()
        .textContent())!

      await act(async () => {
        await browser.locator('[data-testid="query-only-replace"]').first().click()
      })

      await expect(browser.locator('[data-testid="bfcache-id"]').first()).toHaveText(
        initialBFCacheId
      )
      await expect(browser.locator('[data-testid="leaf-input"]').first()).toHaveValue('hello')
    }
  )

  test('preserves form state across router.refresh()', async ({ browser }) => {
    const act = await setup(browser, '/x/1')
    await typeInto(browser, '[data-testid="leaf-input"]', 'hello')

    await act(async () => {
      await browser.locator('[data-testid="refresh"]').first().click()
    })

    await expect(browser.locator('[data-testid="leaf-input"]').first()).toHaveValue('hello')
  })

  test('preserves form state when returning to a search-param URL via browser back', async ({
    browser,
  }) => {
    const act = await setup(browser, '/x/1')
    await typeInto(browser, '[data-testid="leaf-input"]', 'hello')

    await act(async () => {
      await browser.locator('input[data-link-accordion="/x/1?q=2"]').first().click()
      await browser.locator('a[href="/x/1?q=2"]').first().click()
    })

    await browser
      .locator('[data-testid="search"][data-value="q=2"]')
      .first()
      .waitFor({ timeout: 5_000 })
    await expect(browser.locator('[data-testid="leaf-input"]').first()).toHaveValue('hello')

    await act(async () => {
      await browser.locator('input[data-link-accordion="/x/2"]').first().click()
      await browser.locator('a[href="/x/2"]').first().click()
    })

    await browser.back()
    await expect(browser.locator('[data-testid="pathname"]').first()).toHaveText('/x/1')
    await browser
      .locator('[data-testid="search"][data-value="q=2"]')
      .first()
      .waitFor({ timeout: 5_000 })
    await expect(browser.locator('[data-testid="leaf-input"]').first()).toHaveValue('hello')
  })

  test('preserves form state across a server action that calls refresh()', async ({ browser }) => {
    const act = await setup(browser, '/x/1')
    await typeInto(browser, '[data-testid="leaf-input"]', 'hello')

    await act(async () => {
      await browser.locator('[data-testid="server-action-refresh"]').first().click()
    })

    await expect(browser.locator('[data-testid="leaf-input"]').first()).toHaveValue('hello')
  })
})
