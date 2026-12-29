import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { retry } from '../../element-reads.util.ts'
import { click, readText } from '../browser-steps.util.ts'

// Ports the source folder's `test-utils.ts`.

// In dev the first request to a not-yet-registered dynamic route can return a
// transient 404 (a cold-start race, observed flaking in CI). Warm the route up
// with a direct request before driving the browser so the navigation is
// deterministic.
async function warmUpRoute(next: NextApp, pathname: string) {
  await retry(async () => {
    const res = await fetch(next.url + pathname)
    expect(res.status).toBe(200)
  })
}

// The shadowing pages route can also be a catch-all. `/en` and `/en/about` are
// App Router pages (`app/[lang]` and `app/[lang]/about`), but a Pages Router
// catch-all matches them too. A catch-all absorbs a variable number of
// segments, so these variants exercise both a single-segment (`/en`) and a
// multi-segment (`/en/about`) target. The optional catch-all (`[[...slug]]`)
// additionally owns `/`.
export function testCatchAllShadowing(variant: { source: string; label: string; dir: string }) {
  test.describe(`pages-to-app-routing with cross-router shadowing via a ${variant.label}`, () => {
    const next = createNextApp({
      source: variant.source,
      setup: { files: fileRef(`fixtures/${variant.dir}`) },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should client-navigate to a single-segment app route shadowed by the pages catch-all', async ({
      browser,
    }) => {
      await warmUpRoute(next, '/')

      await openPage(browser, next, '/')
      expect(await readText(browser, '#page-title')).toBe('Pages Home')

      await click(browser, '#to-lang-link')

      await retry(async () => {
        expect(await browser.url()).toContain('/en')
        expect(await readText(browser, '#page-title')).not.toBe('Pages Home')
      }, 15_000)

      expect(await readText(browser, '#page-title')).toBe('App Lang: en')
    })

    test('should client-navigate to a multi-segment app route shadowed by the pages catch-all', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      expect(await readText(browser, '#page-title')).toBe('Pages Home')

      await click(browser, '#to-lang-about-link')

      await retry(async () => {
        expect(await browser.url()).toContain('/en/about')
        expect(await readText(browser, '#page-title')).not.toBe('Pages Home')
      }, 15_000)

      expect(await readText(browser, '#page-title')).toBe('App About: en')
    })
  })
}
