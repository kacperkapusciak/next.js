// Ported from test/development/client-dev-overlay/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'

/** The menu's `innerText`, with its line breaks. It is in the overlay's shadow DOM. */
async function readDevToolsMenu(browser: Browser) {
  await browser.locator('#nextjs-dev-tools-menu').first().waitFor({ timeout: 5_000 })
  return browser.evaluate(
    () =>
      document
        .querySelector('nextjs-portal')!
        .shadowRoot!.querySelector<HTMLElement>('#nextjs-dev-tools-menu')!.innerText
  )
}

test.describe('client-dev-overlay', () => {
  const next = createNextApp({
    source: 'test/development/client-dev-overlay/index.test.ts',
    setup: {
      files: {
        pages: fileRef('pages'),
      },
      env: {
        // Disable the cooldown period for the dev indicator so that hiding the indicator in a test doesn't
        // impact subsequent tests.
        __NEXT_DEV_INDICATOR_COOLDOWN_MS: '0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // The `Playwright.hasElementByCssSelector` cannot be used for elements inside a shadow DOM.
  function elementExistsInNextJSPortalShadowDOM(browser: Browser, selector: string) {
    return browser.evaluate<boolean>(
      `!!document.querySelector('nextjs-portal').shadowRoot.querySelector('${selector}')`
    )
  }
  const selectors = {
    fullScreenDialog: '[data-nextjs-dialog]',
    toast: '[data-nextjs-toast]',
    popover: '[data-nextjs-dev-tools-button]',
    indicator: '[data-next-badge-root]',
    minimizeButton: 'body',
    preferencesButton: '[data-preferences]',
    hideButton: '[data-hide-dev-tools]',
  }
  function getToast(browser: Browser) {
    return browser.locator(selectors.toast).first()
  }
  function getPopover(browser: Browser) {
    return browser.locator(selectors.popover).first()
  }
  function getMinimizeButton(browser: Browser) {
    return browser.locator(selectors.minimizeButton).first()
  }
  function getHideButton(browser: Browser) {
    return browser.locator(selectors.hideButton).first()
  }
  function getPreferencesButton(browser: Browser) {
    return browser.locator(selectors.preferencesButton).first()
  }

  test('should be able to fullscreen the minimized overlay', async ({ browser }) => {
    await openPage(browser, next, '/')
    await getMinimizeButton(browser).click()
    await getToast(browser).click()

    await expect
      .poll(() => elementExistsInNextJSPortalShadowDOM(browser, selectors.fullScreenDialog), {
        timeout: 3_000,
      })
      .toBe(true)
  })

  test('should be able to minimize the fullscreen overlay', async ({ browser }) => {
    await openPage(browser, next, '/')
    await getMinimizeButton(browser).click()
    expect(await elementExistsInNextJSPortalShadowDOM(browser, selectors.toast)).toBe(true)
  })

  test('should hide current diagnostics and show the indicator for a new error', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await getMinimizeButton(browser).click()
    await getPopover(browser).click()
    await getPreferencesButton(browser).click()
    await getHideButton(browser).click()

    await expect
      .poll(
        () =>
          browser.evaluate(
            `getComputedStyle(document.querySelector('nextjs-portal').shadowRoot.querySelector('${selectors.indicator}')).display`
          ),
        { timeout: 3_000 }
      )
      .toBe('none')

    const originalContent = await next.call<string>('readFile', 'pages/index.js')
    try {
      await next.patchFile(
        'pages/index.js',
        originalContent.replace('example runtime error', 'another runtime error')
      )
      await expect
        .poll(
          () =>
            browser.evaluate(
              `getComputedStyle(document.querySelector('nextjs-portal').shadowRoot.querySelector('${selectors.indicator}')).display`
            ),
          { timeout: 3_000 }
        )
        .toBe('block')
    } finally {
      await next.patchFile('pages/index.js', originalContent)
    }
  })

  test('should be possible to hide the minimized overlay when there are no errors', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const originalContent = await next.call<string>('readFile', 'pages/index.js')
    try {
      await next.patchFile('pages/index.js', (content) => {
        return content!.replace(`throw Error('example runtime error')`, '')
      })

      await getMinimizeButton(browser).click()
      await getPopover(browser).click()
      await getPreferencesButton(browser).click()
      await getHideButton(browser).click()

      await expect(async () => {
        const display = await browser.evaluate(
          `getComputedStyle(document.querySelector('nextjs-portal').shadowRoot.querySelector('${selectors.indicator}')).display`
        )
        expect(display).toBe('none')
      }).toPass({ timeout: 3_000 })
    } finally {
      await next.patchFile('pages/index.js', originalContent)
    }
  })

  test('should have a role of "dialog" if the page is focused', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect
      .poll(() => elementExistsInNextJSPortalShadowDOM(browser, '[role="dialog"]'), {
        timeout: 3_000,
      })
      .toBe(true)
  })

  test('should nudge to use Turbopack unless Turbopack is disabled', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Don't use toggleDevToolsIndicatorPopover because this is asserting something in the old dev tools menu which isn't preset yet in the new UI.
    const devToolsIndicator = browser.locator(
      'nextjs-portal [data-nextjs-dev-tools-button]:visible'
    )
    await devToolsIndicator.waitFor({ timeout: 5_000 })
    await devToolsIndicator.click()

    const menuText = await readDevToolsMenu(browser)
    if (isTurbopack) {
      await expectInlineSnapshot(
        menuText,
        `
       "Diagnostics
       1
       Route
       Static
       Bundler
       Turbopack
       Preferences"
      `
      )
    } else {
      await expectInlineSnapshot(
        menuText,
        `
       "Diagnostics
       1
       Route
       Static
       Bundler
       Webpack
       Preferences"
      `
      )
    }
  })
})

test.describe('client-dev-overlay with Cache Components', () => {
  const next = createNextApp({
    source: 'test/development/client-dev-overlay/index.test.ts',
    setup: {
      files: {
        pages: fileRef('pages'),
        'next.config.js': `
        module.exports = {
          cacheComponents: true,
        }
      `,
      },
      env: {
        __NEXT_DEV_INDICATOR_COOLDOWN_MS: '0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show Cache Components as enabled in the devtools menu', async ({ browser }) => {
    await openPage(browser, next, '/')

    const devToolsIndicator = browser.locator(
      'nextjs-portal [data-nextjs-dev-tools-button]:visible'
    )
    await devToolsIndicator.waitFor({ timeout: 5_000 })
    await devToolsIndicator.click()

    const menuText = await readDevToolsMenu(browser)

    // Should include Cache Components
    expect(menuText).toContain('Cache Components')
    expect(menuText).toContain('Enabled')

    // Should also include Turbopack info
    if (isTurbopack) {
      await expectInlineSnapshot(
        menuText,
        `
       "Diagnostics
       1
       Route
       Static
       Bundler
       Turbopack
       Cache Components
       Enabled
       Preferences"
      `
      )
    } else {
      await expectInlineSnapshot(
        menuText,
        `
       "Diagnostics
       1
       Route
       Static
       Bundler
       Webpack
       Cache Components
       Enabled
       Preferences"
      `
      )
    }
  })
})
