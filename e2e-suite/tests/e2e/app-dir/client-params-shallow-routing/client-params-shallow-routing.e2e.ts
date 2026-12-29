// Ported from test/e2e/app-dir/client-params-shallow-routing/client-params-shallow-routing.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

test.describe('client-params-shallow-routing', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/client-params-shallow-routing/client-params-shallow-routing.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function waitForRenderedQuery(browser: Browser, q: string) {
    const renderedQuery = browser.locator('#rendered-q')
    await renderedQuery.waitFor({ timeout: 5_000 })
    await expect(renderedQuery).toHaveText(q, { timeout: 3_000 })
  }

  // Each keystroke writes the URL with replaceState.
  async function typeIntoInput(browser: Browser) {
    const input = browser.locator('#input')
    await input.waitFor({ timeout: 5_000 })
    // Focus once: a keystroke after the input lost its focus has to be dropped.
    await input.focus()
    await browser.keyboard.type('abc')
    await waitForRenderedQuery(browser, 'abc')
  }

  // Enter writes the URL with pushState. Unlike clicking a button, this keeps
  // the focus on the input.
  async function pushState(browser: Browser) {
    await browser.keyboard.down('Enter')
    await browser.keyboard.up('Enter')
    await waitForRenderedQuery(browser, 'pushed')
  }

  // If the page suspends, the nearest Suspense fallback hides the input, so it
  // loses focus and the rest of the keystrokes are dropped.
  async function expectInputToKeepFocus(browser: Browser) {
    const input = browser.locator('#input')
    await input.waitFor({ timeout: 5_000 })
    expect(await input.inputValue()).toBe('abc')
    expect(await browser.evaluate('document.activeElement.id')).toBe('input')
  }

  async function expectNoSyncAccessWarning(browser: Browser) {
    expect(await browserLogs(browser)).not.toContain(
      expect.objectContaining({
        message: expect.stringContaining('nextjs.org/docs/messages/sync-dynamic-apis'),
      })
    )
  }

  test.describe('use(params) in a client page', () => {
    test('should not suspend on replaceState', async ({ browser }) => {
      await openPage(browser, next, '/page-params/1')
      await typeIntoInput(browser)
      await expectInputToKeepFocus(browser)
      await expect(browser.locator('#id')).toHaveText('1')
    })

    test('should not suspend on pushState', async ({ browser }) => {
      await openPage(browser, next, '/page-params/1')
      await typeIntoInput(browser)
      await pushState(browser)
      await expectInputToKeepFocus(browser)
      await expect(browser.locator('#id')).toHaveText('1')
    })

    test('should not warn about sync access when a param shares a name with a field of the promise', async ({
      browser,
    }) => {
      await openPage(browser, next, '/param-named-value/1', { recordLogs: true })
      await typeIntoInput(browser)
      await pushState(browser)
      await expect(browser.locator('#value')).toHaveText('1')
      await expectNoSyncAccessWarning(browser)
    })
  })

  test.describe('use(searchParams) in a client page', () => {
    test('should not suspend on replaceState', async ({ browser }) => {
      await openPage(browser, next, '/page-search-params')
      await typeIntoInput(browser)
      await expectInputToKeepFocus(browser)
      await expect(browser.locator('#q')).toHaveText('abc')
    })

    test('should not suspend on pushState', async ({ browser }) => {
      await openPage(browser, next, '/page-search-params')
      await typeIntoInput(browser)
      await pushState(browser)
      await expectInputToKeepFocus(browser)
      await expect(browser.locator('#q')).toHaveText('pushed')
    })

    test('should not suspend when traversing between shallow history entries', async ({
      browser,
    }) => {
      await openPage(browser, next, '/page-search-params')
      await typeIntoInput(browser)
      await pushState(browser)
      await browser.back()
      await waitForRenderedQuery(browser, 'abc')
      await expect(browser.locator('#q')).toHaveText('abc')
      await browser.forward()
      await waitForRenderedQuery(browser, 'pushed')
      await expect(browser.locator('#q')).toHaveText('pushed')
      await expectInputToKeepFocus(browser)
    })

    test('should not warn about sync access when a search param shares a name with a field of the promise', async ({
      browser,
    }) => {
      await openPage(browser, next, '/page-search-params?q=1&status=2&value=3', {
        recordLogs: true,
      })
      await expect(browser.locator('#q')).toHaveText('1')
      await typeIntoInput(browser)
      await pushState(browser)
      await expectNoSyncAccessWarning(browser)
    })
  })
})
