// Ported from test/e2e/invalid-href/invalid-href.test.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

test.describe('Invalid hrefs', () => {
  const next = createNextApp({
    source: 'test/e2e/invalid-href/invalid-href.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  const showsError = async (
    browser: Browser,
    pathname: string,
    regex: RegExp,
    click = false,
    isWarn = false
  ) => {
    await openPage(browser, next, pathname)
    await browser.locator('#click-me').waitFor({ timeout: 10_000 })
    if (isWarn) {
      await browser.evaluate(`(function() {
          window.warnLogs = []
          var origWarn = window.console.warn
          window.console.warn = (...args) => {
            window.warnLogs.push(args.join(' '))
            origWarn.apply(window.console, args)
          }
        })()`)
    }
    if (click) {
      await browser.locator('#click-me').click()
      await setTimeout(500)
    }
    if (isWarn) {
      await expect(async () => {
        const warnLogs = await browser.evaluate<string[]>('window.warnLogs')
        expect(warnLogs.join('\n')).toMatch(regex)
      }).toPass({ timeout: 3_000 })
    } else {
      await overlay(browser).waitForRedbox()
      const errorContent = await overlay(browser).getRedboxHeader()
      expect(errorContent).toMatch(regex)
    }
  }

  const noError = async (browser: Browser, pathname: string, click = false) => {
    await openPage(browser, next, '/')
    await browser.evaluate(`(function() {
        window.caughtErrors = []
        window.addEventListener('error', function (error) {
          window.caughtErrors.push(error.message || 1)
        })
        window.addEventListener('unhandledrejection', function (error) {
          window.caughtErrors.push(error.message || 1)
        })
        window.next.router.replace('${pathname}')
      })()`)
    await browser.locator('#click-me').waitFor({ timeout: 10_000 })
    if (click) {
      await browser.locator('#click-me').click()
      await setTimeout(500)
    }
    const caughtErrors = await browser.evaluate(`window.caughtErrors`)
    expect(caughtErrors).toHaveLength(0)
  }

  if (!isNextDev) {
    test('does not show error in production when mailto: is used as href on Link', async ({
      browser,
    }) => {
      await noError(browser, '/first')
    })

    test('does not show error in production when https:// is used in href on Link', async ({
      browser,
    }) => {
      await noError(browser, '/second')
    })

    test('does not show error in production when exotic protocols are used in href in Link', async ({
      browser,
    }) => {
      await openPage(browser, next, '/exotic-href', { recordLogs: true })
      expect((await browserLogs(browser)).filter((x) => x.source === 'error')).toEqual([])
    })

    test('does not show error when internal href is used with external as', async ({ browser }) => {
      await noError(browser, '/invalid-relative', true)
    })

    test('shows error when dynamic route mismatch is used on Link', async ({ browser }) => {
      await openPage(browser, next, '/dynamic-route-mismatch')
      await browser.evaluate(`(function() {
          window.caughtErrors = []
          window.addEventListener('unhandledrejection', (error) => {
            window.caughtErrors.push(error.reason.message)
          })
        })()`)
      await browser.locator('a').first().click()
      await setTimeout(500)
      const errors = await browser.evaluate<string[]>('window.caughtErrors')
      expect(
        errors.find((err: string) =>
          err.includes(
            'The provided `as` value (/blog/post-1) is incompatible with the `href` value (/[post]). Read more: https://nextjs.org/docs/messages/incompatible-href-as'
          )
        )
      ).toBeTruthy()
    })

    test("doesn't fail on invalid url", async ({ browser }) => {
      await noError(browser, '/third')
    })

    test('renders a link with invalid href', async () => {
      const $ = await render$('/third')
      expect($('#click-me').attr('href')).toBe('https://')
    })

    test('renders a link with mailto: href', async () => {
      const $ = await render$('/first')
      expect($('#click-me').attr('href')).toBe('mailto:idk@idk.com')
    })
  }

  if (isNextDev) {
    test('does not show error when mailto: is used as href on Link', async ({ browser }) => {
      await noError(browser, '/first')
    })

    test('does not show error when https:// is used as href in Link', async ({ browser }) => {
      await noError(browser, '/second')
    })

    test('does not show error when exotic protocols are used in href in Link', async ({
      browser,
    }) => {
      await openPage(browser, next, '/exotic-href', { recordLogs: true })
      expect((await browserLogs(browser)).filter((x) => x.source === 'error')).toEqual([])
    })

    test('shows error when dynamic route mismatch is used on Link', async ({ browser }) => {
      await showsError(
        browser,
        '/dynamic-route-mismatch',
        /The provided `as` value \(\/blog\/post-1\) is incompatible with the `href` value \(\/\[post\]\)/,
        true
      )
    })

    test('shows error when internal href is used with external as', async ({ browser }) => {
      await showsError(
        browser,
        '/invalid-relative',
        /Invalid href: "\/second" and as: "mailto:hello@example\.com", received relative href and external as/,
        true
      )
    })

    test('does not throw error when dynamic route mismatch is used on Link and params are manually provided', async ({
      browser,
    }) => {
      await noError(browser, '/dynamic-route-mismatch-manual', true)
    })

    test("doesn't fail on invalid url", async ({ browser }) => {
      await noError(browser, '/third')
    })

    test('shows warning when dynamic route mismatch is used on Link', async ({ browser }) => {
      await showsError(
        browser,
        '/dynamic-route-mismatch',
        /Mismatching `as` and `href` failed to manually provide the params: post in the `href`'s `query`/,
        true,
        true
      )
    })
  }
})
