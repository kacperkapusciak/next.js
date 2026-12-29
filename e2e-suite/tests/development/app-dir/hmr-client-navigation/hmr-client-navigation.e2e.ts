// Ported from test/development/app-dir/hmr-client-navigation/hmr-client-navigation.test.ts
import { join } from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

// Edits to client components that only the destination of a client-side
// navigation uses must be applied with Fast Refresh. The destination's HMR
// chunk list is not part of the HTML that was loaded initially, so it has to
// be loaded and subscribed to as part of the navigation.
test.describe('hmr-client-navigation', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-client-navigation/hmr-client-navigation.test.ts',
    setup: { patchFileDelay: 500 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function openBrowser(browser: Browser, url: string) {
    let page!: LivePage
    await openPage(browser, next, url, {
      beforePageLoad(browserPage) {
        page = browserPage
      },
    })
    return { act: createRouterAct(page) }
  }

  // Returns an identifier of the current document. It changes on a full page
  // load, so it is used to assert that navigations and edits are soft.
  function getTimeOrigin(browser: Browser): Promise<number> {
    return browser.evaluate<number>('performance.timeOrigin')
  }

  async function navigate(browser: Browser, act: RouterAct, href: string) {
    await act(async () => {
      await browser.locator(`input[data-link-accordion="${href}"]`).click()
      await browser.locator(`a[href="${href}"]`).click()
    })
  }

  async function expectEditApplied({
    browser,
    selector,
    filePath,
    text,
  }: {
    browser: Browser
    selector: string
    filePath: string
    text: string
  }) {
    await browser.locator(selector).waitFor({ timeout: 5_000 })
    await expect(browser.locator(selector)).toHaveText(text, { timeout: 3_000 })

    const originalContent = await next.call<string>('readFile', filePath)
    try {
      await next.patchFile(filePath, originalContent.replace(`>${text}<`, `>${text} edited<`))

      await expect(browser.locator(selector)).toHaveText(`${text} edited`, { timeout: 3_000 })
    } finally {
      await next.patchFile(filePath, originalContent)
    }
  }

  test('should apply edits to a client page after a client-side navigation', async ({
    browser,
  }) => {
    const { act } = await openBrowser(browser, '/')
    const timeOrigin = await getTimeOrigin(browser)

    await navigate(browser, act, '/client-page')
    await expectEditApplied({
      browser,
      selector: '#client-page',
      filePath: join('app', 'client-page', 'page.tsx'),
      text: 'client page',
    })

    // Neither the navigation nor the edit may load a new document.
    expect(await getTimeOrigin(browser)).toEqual(timeOrigin)
  })

  test('should apply edits to a client component of a server page after a client-side navigation', async ({
    browser,
  }) => {
    const { act } = await openBrowser(browser, '/')
    const timeOrigin = await getTimeOrigin(browser)

    await navigate(browser, act, '/server-page')
    await expectEditApplied({
      browser,
      selector: '#server-page-client-component',
      filePath: join('app', 'server-page', 'client-component.tsx'),
      text: 'client component',
    })

    // Neither the navigation nor the edit may load a new document.
    expect(await getTimeOrigin(browser)).toEqual(timeOrigin)
  })

  test('should apply edits to a client page that was loaded directly', async ({ browser }) => {
    await openBrowser(browser, '/client-page')
    const timeOrigin = await getTimeOrigin(browser)

    await expectEditApplied({
      browser,
      selector: '#client-page',
      filePath: join('app', 'client-page', 'page.tsx'),
      text: 'client page',
    })

    // The edit may not load a new document.
    expect(await getTimeOrigin(browser)).toEqual(timeOrigin)
  })
})
