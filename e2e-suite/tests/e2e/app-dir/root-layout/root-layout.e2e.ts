// Ported from test/e2e/app-dir/root-layout/root-layout.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'
import { element } from '../element.util.ts'

test.describe('app-dir root layout', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/root-layout/root-layout.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    // TODO-APP: re-enable after reworking the error overlay.
    test.describe(
      'Missing required tags',
      { skip: 're-enable after reworking the error overlay' },
      () => {
        test('should error on page load', async ({ browser }) => {
          await openPage(browser, next, '/missing-tags', {
            waitHydration: false,
          })

          await overlay(browser).waitForRedbox()
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
        "Please make sure to include the following tags in your root layout: <html>, <body>.

        Missing required root layout tags: html, body"
      `
          )
        })

        test('should error on page navigation', async ({ browser }) => {
          await openPage(browser, next, '/has-tags', {
            waitHydration: false,
          })
          await (await element(browser, 'a')).click()

          await overlay(browser).waitForRedbox()
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
        "Please make sure to include the following tags in your root layout: <html>, <body>.

        Missing required root layout tags: html, body"
      `
          )
        })

        test('should error on page load on static generation', async ({ browser }) => {
          await openPage(browser, next, '/static-missing-tags/slug', {
            waitHydration: false,
          })

          await overlay(browser).waitForRedbox()
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
        "Please make sure to include the following tags in your root layout: <html>, <body>.

        Missing required root layout tags: html, body"
      `
          )
        })
      }
    )
  }

  test.describe('Should do a mpa navigation when switching root layout', () => {
    test('should work with basic routes', async ({ browser }) => {
      await openPage(browser, next, '/basic-route')

      await expect(await element(browser, '#basic-route')).toHaveText('Basic route')
      await browser.evaluate('window.__TEST_NO_RELOAD = true')

      // Navigate to page with same root layout
      await (await element(browser, 'a')).click()
      await expect(await element(browser, '#inner-basic-route', 10_000)).toHaveText(
        'Inner basic route'
      )
      expect(await browser.evaluate('window.__TEST_NO_RELOAD')).toBe(true)

      // Navigate to page with different root layout
      await (await element(browser, 'a')).click()
      await expect(await element(browser, '#route-group', 10_000)).toHaveText('Route group')
      expect(await browser.evaluate('window.__TEST_NO_RELOAD ?? null')).toBe(null)
    })

    test('should work with route groups', async ({ browser }) => {
      await openPage(browser, next, '/route-group')

      await expect(await element(browser, '#route-group')).toHaveText('Route group')
      await browser.evaluate('window.__TEST_NO_RELOAD = true')

      // Navigate to page with same root layout
      await (await element(browser, 'a')).click()
      await expect(await element(browser, '#nested-route-group', 10_000)).toHaveText(
        'Nested route group'
      )
      expect(await browser.evaluate('window.__TEST_NO_RELOAD')).toBe(true)

      // Navigate to page with different root layout
      await (await element(browser, 'a')).click()
      await expect(await element(browser, '#parallel-one', 10_000)).toHaveText('One')
      await expect(await element(browser, '#parallel-two', 10_000)).toHaveText('Two')
      expect(await browser.evaluate('window.__TEST_NO_RELOAD ?? null')).toBe(null)
    })

    test('should work with parallel routes', async ({ browser }) => {
      await openPage(browser, next, '/with-parallel-routes')

      await expect(await element(browser, '#parallel-one')).toHaveText('One')
      await expect(await element(browser, '#parallel-two')).toHaveText('Two')
      await browser.evaluate('window.__TEST_NO_RELOAD = true')

      // Navigate to page with same root layout
      await expect(async () => {
        await (await element(browser, 'a')).click()
        await expect(await element(browser, '#parallel-one-inner', 10_000)).toHaveText('One inner')
        expect(await browser.evaluate('window.__TEST_NO_RELOAD')).toBe(true)
      }).toPass({ timeout: 30_000, intervals: [1_000] })

      // Navigate to page with different root layout
      await expect(async () => {
        await (await element(browser, 'a')).click()
        await expect(await element(browser, '#dynamic-hello', 10_000)).toHaveText('dynamic hello')
      }).toPass({ timeout: 30_000, intervals: [1_000] })
      expect(await browser.evaluate('window.__TEST_NO_RELOAD ?? null')).toBe(null)
    })

    test('should work with dynamic routes', async ({ browser }) => {
      await openPage(browser, next, '/dynamic/first')

      await expect(await element(browser, '#dynamic-first')).toHaveText('dynamic first')
      await browser.evaluate('window.__TEST_NO_RELOAD = true')

      // Navigate to page with same root layout
      await (await element(browser, 'a')).click()
      await expect(await element(browser, '#dynamic-first-second', 10_000)).toHaveText(
        'dynamic first second'
      )
      expect(await browser.evaluate('window.__TEST_NO_RELOAD')).toBe(true)

      // Navigate to page with different root layout
      await (await element(browser, 'a')).click()
      await expect(await element(browser, '#inner-basic-route', 10_000)).toHaveText(
        'Inner basic route'
      )
      expect(await browser.evaluate('window.__TEST_NO_RELOAD ?? null')).toBe(null)
    })

    test('should work with dynamic catchall routes', async ({ browser }) => {
      await openPage(browser, next, '/dynamic-catchall/slug')

      await expect(await element(browser, '#catchall-slug')).toHaveText('catchall slug')
      await browser.evaluate('window.__TEST_NO_RELOAD = true')

      // Navigate to page with same root layout
      await (await element(browser, '#to-next-url')).click()
      await expect(await element(browser, '#catchall-slug-slug', 10_000)).toHaveText(
        'catchall slug slug'
      )
      expect(await browser.evaluate('window.__TEST_NO_RELOAD')).toBe(true)

      // Navigate to page with different root layout
      await (await element(browser, '#to-dynamic-first')).click()
      await expect(await element(browser, '#dynamic-first')).toHaveText('dynamic first')
      expect(await browser.evaluate('window.__TEST_NO_RELOAD ?? null')).toBe(null)
    })

    test('should work with static routes', async ({ browser }) => {
      await openPage(browser, next, '/static-mpa-navigation/slug1')

      await expect(await element(browser, '#static-slug1')).toHaveText('static slug1')
      await browser.evaluate('window.__TEST_NO_RELOAD = true')

      // Navigate to page with same root layout
      await (await element(browser, 'a')).click()
      await expect(await element(browser, '#static-slug2', 10_000)).toHaveText('static slug2')
      expect(await browser.evaluate('window.__TEST_NO_RELOAD')).toBe(true)

      // Navigate to page with different root layout
      await (await element(browser, 'a')).click()
      await expect(await element(browser, '#basic-route')).toHaveText('Basic route')
      expect(await browser.evaluate('window.__TEST_NO_RELOAD ?? null')).toBe(null)

      const res = await fetch(`${next.url}/static-mpa-navigation/slug-not-existed`)
      expect(res.status).toBe(404)
    })
  })

  test('should correctly handle navigation between multiple root layouts', async ({ browser }) => {
    await openPage(browser, next, '/root-layout-a')

    await element(browser, '#root-a', 10_000)
    expect(await browser.evaluate(`!!document.querySelector('#root-b')`)).toBe(false)
    await (await element(browser, '#link-to-b')).click()
    await element(browser, '#root-b', 10_000)
    expect(await browser.evaluate(`!!document.querySelector('#root-a')`)).toBe(false)
  })

  test('should correctly handle navigation between multiple root layouts when redirecting in a server action', async ({
    browser,
  }) => {
    await openPage(browser, next, '/root-layout-a')

    await element(browser, '#action-redirect-to-b', 10_000)
    expect(await browser.evaluate(`!!document.querySelector('#root-b')`)).toBe(false)
    await (await element(browser, '#action-redirect-to-b')).click()
    await element(browser, '#root-b', 10_000)
    expect(await browser.evaluate(`!!document.querySelector('#root-a')`)).toBe(false)
  })
})
