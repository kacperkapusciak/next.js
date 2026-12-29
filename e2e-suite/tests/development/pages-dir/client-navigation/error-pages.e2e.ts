// Ported from test/development/pages-dir/client-navigation/error-pages.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Client navigation on error pages', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/error-pages.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not reload when visiting /_error directly', async ({ browser }) => {
    const { status } = await fetch(next.url + '/_error')
    await openPage(browser, next, '/_error')

    await browser.evaluate('window.hello = true')

    // wait on-demand-entries timeout since it can trigger
    // reloading non-stop
    for (let i = 0; i < 15; i++) {
      expect(await browser.evaluate('window.hello')).toBe(true)
      await setTimeout(1000)
    }
    const html = await browser.evaluate<string>('document.documentElement.innerHTML')

    expect(status).toBe(404)
    expect(html).toContain('This page could not be found')
    expect(html).toContain('404')
  })

  test.describe('with 404 pages', () => {
    test('should 404 on not existent page', async ({ browser }) => {
      await openPage(browser, next, '/non-existent')
      await expect(browser.locator('h1').first()).toHaveText('404')
      await expect(browser.locator('h2').first()).toHaveText('This page could not be found.')
    })

    test('should 404 on wrong casing', async ({ browser }) => {
      await openPage(browser, next, '/nAv/AbOuT')
      await expect(browser.locator('h1').first()).toHaveText('404')
      await expect(browser.locator('h2').first()).toHaveText('This page could not be found.')
    })

    test('should get url dynamic param', async ({ browser }) => {
      await openPage(browser, next, '/dynamic/dynamic-part/route')
      await expect(browser.locator('p').first()).toHaveText('dynamic-part')
    })

    test('should 404 on wrong casing of url dynamic param', async ({ browser }) => {
      await openPage(browser, next, '/dynamic/dynamic-part/RoUtE')
      await expect(browser.locator('h1').first()).toHaveText('404')
      await expect(browser.locator('h2').first()).toHaveText('This page could not be found.')
    })

    test('should not 404 for <page>/', async ({ browser }) => {
      await openPage(browser, next, '/nav/about/')
      await expect(browser.locator('p').first()).toHaveText('This is the about page.')
    })

    test('should should not contain a page script in a 404 page', async ({ browser }) => {
      await openPage(browser, next, '/non-existent')
      const sources = await browser.evaluate(() =>
        Array.from(
          document.querySelectorAll('script[src]'),
          (script) => script.getAttribute('src')!
        )
      )
      for (const src of sources) {
        expect(src.includes('/non-existent')).toBeFalsy()
      }
    })
  })
})
