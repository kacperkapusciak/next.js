// Ported from test/development/app-dir/cache-components-spurious-cache-invalidation/persistent-handler.test.ts
import * as nodeFs from 'node:fs'
import * as nodePath from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { waitForStableCachedValue } from './cache-values.util.ts'

test.describe('cache-components-spurious-cache-invalidation - persistent cache handler', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-components-spurious-cache-invalidation/persistent-handler.test.ts',
    setup: { files: fileRef('fixtures/persistent-handler') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('discards use cache entries across dev server restarts', async ({ browser }) => {
    await openPage(browser, next, '/')
    const stableValue = await waitForStableCachedValue(next, browser)

    await next.call('stop')

    // The custom cache handler persists entries on disk. Ensure they're
    // actually there — otherwise a fresh value after the restart wouldn't
    // prove anything (it could just mean nothing was persisted).
    const persistedEntries = nodeFs.readdirSync(nodePath.join(next.testDir, '.file-system-cache'))
    expect(persistedEntries.length).toBeGreaterThan(0)

    await next.call('start')

    await openPage(browser, next, '/')
    const newStableValue = await waitForStableCachedValue(next, browser)
    expect(newStableValue).not.toBe(stableValue)
  })

  test('discards use cache entries when a previous run made the same edit', async ({ browser }) => {
    await openPage(browser, next, '/')
    await waitForStableCachedValue(next, browser)

    const originalPage = await next.call<string>('readFile', 'app/page.tsx')
    const editedPage = originalPage.replace('<main>', '<main><p id="edited-marker">edited</p>')
    expect(editedPage).not.toBe(originalPage)

    async function waitForMarker(b: Browser, present: boolean) {
      await expect(async () => {
        await openPage(b, next, '/', { waitHydration: false })
        expect(await b.evaluate(`!!document.querySelector('#edited-marker')`)).toBe(present)
      }).toPass({ timeout: 15_000 })
    }

    try {
      await next.patchFile('app/page.tsx', editedPage)
      await waitForMarker(browser, true)
      const editedValue = await waitForStableCachedValue(next, browser)

      await next.call('stop')
      await next.call('start')

      // Even though the previous run persisted an entry for this exact code,
      // it must not be served: entries never carry over between runs.
      await openPage(browser, next, '/')
      await next.patchFile('app/page.tsx', originalPage)
      await waitForMarker(browser, false)
      await next.patchFile('app/page.tsx', editedPage)
      await waitForMarker(browser, true)

      const newEditedValue = await waitForStableCachedValue(next, browser)
      expect(newEditedValue).not.toBe(editedValue)
    } finally {
      await next.patchFile('app/page.tsx', originalPage)
    }
  })
})
