// Ported from test/development/app-dir/segment-explorer-globals/segment-explorer-globals.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import { getSegmentExplorerContent } from '../segment-explorer/segment-explorer.util.ts'

test.describe('segment-explorer - globals', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/segment-explorer-globals/segment-explorer-globals.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show global-error segment', async ({ browser }) => {
    await openPage(browser, next, '/runtime-error')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `"app/ [global-error.tsx]"`
    )
  })

  test('should display parallel routes default page when present', async ({ browser }) => {
    await openPage(browser, next, '/404-not-found')
    await expectInlineSnapshot(
      await getSegmentExplorerContent(browser),
      `"app/ [global-not-found.tsx]"`
    )
  })
})
