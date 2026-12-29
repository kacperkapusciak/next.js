// Ported from test/development/app-dir/segment-explorer/segment-explorer-boundaries.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import { expectText } from '../element.util.ts'
import { getSegmentExplorerContent, getSegmentExplorerRoute } from './segment-explorer.util.ts'

test.describe('segment-explorer', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/segment-explorer/segment-explorer-boundaries.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should handle special built-in not-found segments', async ({ browser }) => {
    await openPage(browser, next, '/404')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `"app/ [layout.tsx, not-found.js]"`
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/404')
  })

  test('should show global-error segment', async ({ browser }) => {
    await openPage(browser, next, '/runtime-error')
    await expectInlineSnapshot(await getSegmentExplorerContent(browser), `"app/ [global-error.js]"`)
    // FIXME: handle preserve the url when hitting global-error
    expect(await getSegmentExplorerRoute(browser)).toBe('<empty>')
  })

  test('should show navigation boundaries of the segment', async ({ browser }) => {
    await openPage(browser, next, '/boundary?name=not-found')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     boundary/ [layout.tsx, not-found.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/boundary?name=not-found')

    await openPage(browser, next, '/boundary?name=forbidden', { waitHydration: false })
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     boundary/ [layout.tsx, forbidden.tsx]"
    `
    )

    await openPage(browser, next, '/boundary?name=unauthorized', { waitHydration: false })
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     boundary/ [layout.tsx, unauthorized.tsx]"
    `
    )
  })

  test('should show the loading boundary when it is present', async ({ browser }) => {
    await openPage(browser, next, '/search')
    await browser.locator('input[name="q"]').first().fill('abc')
    await browser.locator('button').first().click() // submit the form

    await expectText(browser, '#loading', 'Loading...')

    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     search/ [layout.tsx, loading.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/search?q=abc')
  })

  test('should show the custom error boundary when present', async ({ browser }) => {
    await openPage(browser, next, '/runtime-error/boundary')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     runtime-error / boundary/ [error.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/runtime-error/boundary')
  })

  test('should display parallel routes default page when present', async ({ browser }) => {
    await openPage(browser, next, '/parallel-default/subroute')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     parallel-default/ [layout.tsx, default.tsx]
     @bar/ [layout.tsx]
     subroute/ [page.tsx]
     @foo/ [default.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/parallel-default/subroute')
  })

  test('should display boundary selector when a segment has only boundary files', async ({
    browser,
  }) => {
    await openPage(browser, next, '/no-layout/framework/blog')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     no-layout/ []
     framework/ [layout.tsx]
     blog/ [layout.tsx, page.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/no-layout/framework/blog')
  })

  test('should render route for index page', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `"app/ [layout.tsx, page.tsx]"`
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/')
  })
})
