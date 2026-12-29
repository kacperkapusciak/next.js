// Ported from test/development/app-dir/segment-explorer/segment-explorer.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import { elementText } from '../element.util.ts'
import { getSegmentExplorerContent, getSegmentExplorerRoute } from './segment-explorer.util.ts'

test.describe('segment-explorer', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/segment-explorer/segment-explorer.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the segment explorer for parallel routes', async ({ browser }) => {
    await openPage(browser, next, '/parallel-routes')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     parallel-routes/ [layout.tsx, page.tsx]
     @bar/ [layout.tsx, page.tsx]
     @foo/ [layout.tsx, page.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/parallel-routes')
  })

  test('should render the segment explorer for parallel routes in edge runtime', async ({
    browser,
  }) => {
    await openPage(browser, next, '/parallel-routes-edge')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     parallel-routes-edge/ [layout.tsx, page.tsx]
     @bar/ [layout.tsx, page.tsx]
     @foo/ [layout.tsx, page.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/parallel-routes-edge')
  })

  test('should render the segment explorer for nested routes', async ({ browser }) => {
    await openPage(browser, next, '/blog/~/grid')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     (v2)/ [layout.tsx]
     blog / (team)/ [layout.tsx, template.tsx]
     ~ / (overview)/ [layout.tsx]
     grid/ [page.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/blog/~/grid')
  })

  test('should cleanup on soft navigation', async ({ browser }) => {
    await openPage(browser, next, '/soft-navigation/a')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     soft-navigation / a/ [page.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/soft-navigation/a')

    await browser.locator('[href="/soft-navigation/b"]').first().click()
    await expect(async () => {
      expect(await elementText(browser, 'body')).toContain('Page B')
    }).toPass({ timeout: 3_000 })

    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     soft-navigation / b/ [page.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/soft-navigation/b')
  })

  test('should handle show file segments in order', async ({ browser }) => {
    await openPage(browser, next, '/file-segments')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `
     "app/ [layout.tsx]
     (all) / file-segments/ [layout.tsx, template.tsx, page.tsx]"
    `
    )
    expect(await getSegmentExplorerRoute(browser)).toBe('/file-segments')
  })

  test('should not have route info panel for pages router', async ({ browser }) => {
    await openPage(browser, next, '/pages-router')
    expect(await browser.locator('[data-segment-explorer]').first().isVisible()).toBe(false)
  })
})
