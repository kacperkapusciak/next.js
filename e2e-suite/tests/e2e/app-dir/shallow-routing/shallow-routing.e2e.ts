// Ported from test/e2e/app-dir/shallow-routing/shallow-routing.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function followLink(browser: Browser, link: string, heading: string, text: string) {
  await browser.locator(link).click()
  await expect(browser.locator(heading)).toHaveText(text, { timeout: 10_000 })
}

async function checkMyData(browser: Browser, text: string) {
  await expect(browser.locator('#my-data')).toHaveText(text, { timeout: 30_000 })
}

test.describe('shallow-routing', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/shallow-routing/shallow-routing.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('pushState', () => {
    test('should support setting data', async ({ browser }) => {
      await openPage(browser, next, '/a')
      await followLink(browser, '#to-pushstate-data', '#pushstate-data', 'PushState Data')
      await browser.locator('#push-state').click()
      await browser.locator('#state-updated').waitFor({ state: 'attached', timeout: 10_000 })
      await browser.locator('#get-latest').click()
      await checkMyData(browser, `{"foo":"bar"}`)
    })

    test('should support setting a different pathname reflected on usePathname', async ({
      browser,
    }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-pushstate-new-pathname',
        '#pushstate-pathname',
        'PushState Pathname'
      )

      await browser.locator('#push-pathname').click()

      // Check usePathname value is the new pathname
      await checkMyData(browser, '/my-non-existent-path')

      // Check current url is the new pathname
      expect(await browser.url()).toBe(`${next.url}/my-non-existent-path`)
    })

    test('should support setting a different searchParam reflected on useSearchParams', async ({
      browser,
    }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-pushstate-new-searchparams',
        '#pushstate-searchparams',
        'PushState SearchParams'
      )

      await browser.locator('#push-searchparams').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/pushstate-new-searchparams?query=foo`)

      // Same cycle a second time
      await browser.locator('#push-searchparams').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo-added')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/pushstate-new-searchparams?query=foo-added`)
    })

    test('should support setting a different url using a string', async ({ browser }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-pushstate-string-url',
        '#pushstate-string-url',
        'PushState String Url'
      )

      await browser.locator('#push-string-url').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/pushstate-string-url?query=foo`)

      // Same cycle a second time
      await browser.locator('#push-string-url').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo-added')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/pushstate-string-url?query=foo-added`)
    })

    test('should work when given a null state value', async ({ browser }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-pushstate-string-url',
        '#pushstate-string-url',
        'PushState String Url'
      )

      await browser.locator('#push-string-url-null').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/pushstate-string-url?query=foo`)

      // Same cycle a second time
      await browser.locator('#push-string-url-null').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo-added')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/pushstate-string-url?query=foo-added`)
    })
  })

  test('should work when given an undefined state value', async ({ browser }) => {
    await openPage(browser, next, '/a')
    await followLink(
      browser,
      '#to-pushstate-string-url',
      '#pushstate-string-url',
      'PushState String Url'
    )

    await browser.locator('#push-string-url-undefined').click()

    // Check useSearchParams value is the new searchparam
    await checkMyData(browser, 'foo')

    // Check current url is the new searchparams
    expect(await browser.url()).toBe(`${next.url}/pushstate-string-url?query=foo`)

    // Same cycle a second time
    await browser.locator('#push-string-url-undefined').click()

    // Check useSearchParams value is the new searchparam
    await checkMyData(browser, 'foo-added')

    // Check current url is the new searchparams
    expect(await browser.url()).toBe(`${next.url}/pushstate-string-url?query=foo-added`)
  })

  test.describe('replaceState', () => {
    test('should support setting data', async ({ browser }) => {
      await openPage(browser, next, '/a')
      await followLink(browser, '#to-replacestate-data', '#replacestate-data', 'ReplaceState Data')
      await browser.locator('#replace-state').click()
      await browser.locator('#state-updated').waitFor({ state: 'attached', timeout: 10_000 })
      await browser.locator('#get-latest').click()
      await checkMyData(browser, `{"foo":"bar"}`)
    })

    test('should support setting a different pathname reflected on usePathname', async ({
      browser,
    }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-replacestate-new-pathname',
        '#replacestate-pathname',
        'ReplaceState Pathname'
      )

      await browser.locator('#replace-pathname').click()

      // Check usePathname value is the new pathname
      await checkMyData(browser, '/my-non-existent-path')

      // Check current url is the new pathname
      expect(await browser.url()).toBe(`${next.url}/my-non-existent-path`)
    })

    test('should support setting a different searchParam reflected on useSearchParams', async ({
      browser,
    }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-replacestate-new-searchparams',
        '#replacestate-searchparams',
        'ReplaceState SearchParams'
      )

      await browser.locator('#replace-searchparams').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/replacestate-new-searchparams?query=foo`)

      // Same cycle a second time
      await browser.locator('#replace-searchparams').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo-added')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/replacestate-new-searchparams?query=foo-added`)
    })

    test('should support setting a different url using a string', async ({ browser }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-replacestate-string-url',
        '#replacestate-string-url',
        'ReplaceState String Url'
      )

      await browser.locator('#replace-string-url').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/replacestate-string-url?query=foo`)

      // Same cycle a second time
      await browser.locator('#replace-string-url').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo-added')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/replacestate-string-url?query=foo-added`)
    })

    test('should work when given a null state value', async ({ browser }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-replacestate-string-url',
        '#replacestate-string-url',
        'ReplaceState String Url'
      )

      await browser.locator('#replace-string-url-null').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/replacestate-string-url?query=foo`)

      // Same cycle a second time
      await browser.locator('#replace-string-url-null').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo-added')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/replacestate-string-url?query=foo-added`)
    })

    test('should work when given an undefined state value', async ({ browser }) => {
      await openPage(browser, next, '/a')
      await followLink(
        browser,
        '#to-replacestate-string-url',
        '#replacestate-string-url',
        'ReplaceState String Url'
      )

      await browser.locator('#replace-string-url-undefined').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/replacestate-string-url?query=foo`)

      // Same cycle a second time
      await browser.locator('#replace-string-url-undefined').click()

      // Check useSearchParams value is the new searchparam
      await checkMyData(browser, 'foo-added')

      // Check current url is the new searchparams
      expect(await browser.url()).toBe(`${next.url}/replacestate-string-url?query=foo-added`)
    })
  })

  test.describe('back and forward', () => {
    test.describe('client-side navigation', () => {
      test('should support setting a different pathname reflected on usePathname and then still support navigating back and forward', async ({
        browser,
      }) => {
        await openPage(browser, next, '/a')
        await followLink(
          browser,
          '#to-pushstate-new-pathname',
          '#pushstate-pathname',
          'PushState Pathname'
        )

        await browser.locator('#push-pathname').click()

        // Check usePathname value is the new pathname
        await checkMyData(browser, '/my-non-existent-path')

        // Check current url is the new pathname
        expect(await browser.url()).toBe(`${next.url}/my-non-existent-path`)

        // Navigate back
        await browser.back()

        // Check usePathname value is the old pathname
        await checkMyData(browser, '/pushstate-new-pathname')

        await browser.forward()

        // Check usePathname value is the old pathname
        await checkMyData(browser, '/my-non-existent-path')
      })
    })

    // Browser navigation using `<a>` and such.
    test.describe('mpa navigation', () => {
      test('should support setting data and then still support navigating back and forward', async ({
        browser,
      }) => {
        await openPage(browser, next, '/a')
        await followLink(browser, '#to-pushstate-data', '#pushstate-data', 'PushState Data')
        await browser.locator('#push-state').click()
        await browser.locator('#state-updated').waitFor({ state: 'attached', timeout: 10_000 })
        await browser.locator('#get-latest').click()

        await checkMyData(browser, `{"foo":"bar"}`)

        await followLink(browser, '#to-a-mpa', '#page-a', 'Page A')

        // Navigate back
        await browser.back()

        // Check usePathname value is the old pathname
        await checkMyData(browser, `{"foo":"bar"}`)

        await browser.forward()

        // The source's `check` clicks again on every try.
        await expect(async () => {
          await browser.locator('#to-a-mpa').click()
          expect(await browser.locator('#page-a').textContent()).toBe('Page A')
        }).toPass({ timeout: 30_000, intervals: [1_000] })
      })

      test('should support hash navigations while continuing to work for pushState/replaceState APIs', async ({
        browser,
      }) => {
        await openPage(browser, next, '/a')
        await followLink(
          browser,
          '#to-pushstate-string-url',
          '#pushstate-string-url',
          'PushState String Url'
        )

        await browser.locator('#hash-navigation').click()

        // Check current url contains the hash
        expect(await browser.url()).toBe(`${next.url}/pushstate-string-url#content`)

        await browser.locator('#push-string-url').click()

        // Check useSearchParams value is the new searchparam
        await checkMyData(browser, 'foo')

        // Check current url is the new searchparams
        expect(await browser.url()).toBe(`${next.url}/pushstate-string-url?query=foo`)

        // Same cycle a second time
        await browser.locator('#push-string-url').click()

        // Check useSearchParams value is the new searchparam
        await checkMyData(browser, 'foo-added')

        // Check current url is the new searchparams
        expect(await browser.url()).toBe(`${next.url}/pushstate-string-url?query=foo-added`)
      })
    })
  })

  test.describe('a component that suspends on data for the new URL', () => {
    // The router applies the URL as a Transition, so React keeps showing the
    // current content until the new content is ready. If it showed the
    // Suspense fallback instead, the input would be hidden and lose focus.
    async function expectInputToKeepFocus(browser: Browser, value: string) {
      expect(await browser.locator('#input').inputValue()).toBe(value)
      expect(await browser.evaluate<string>('document.activeElement.id')).toBe('input')
    }

    async function waitForLoaded(browser: Browser, value: string) {
      await expect(browser.locator('#loaded')).toHaveText(value, { timeout: 3_000 })
    }

    test('should keep showing the current content on replaceState', async ({ browser }) => {
      await openPage(browser, next, '/suspends-on-search-params')
      // Each keystroke writes the URL with replaceState.
      await browser.locator('#input').pressSequentially('abc')
      await waitForLoaded(browser, 'abc')
      await expectInputToKeepFocus(browser, 'abc')
    })

    test('should keep showing the current content on pushState', async ({ browser }) => {
      await openPage(browser, next, '/suspends-on-search-params')
      await browser.locator('#input').click()
      // Enter writes the URL with pushState.
      await browser.keyboard.down('Enter')
      await browser.keyboard.up('Enter')
      await waitForLoaded(browser, 'pushed')
      await expectInputToKeepFocus(browser, '')
    })
  })
})
