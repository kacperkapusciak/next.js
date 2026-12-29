// Ported from test/development/css-hmr-unmounted-chunk/css-hmr-unmounted-chunk.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// Regression test for https://github.com/vercel/next.js/issues/74749
//
// In Turbopack dev, editing a CSS module whose component had unmounted threw
// `Error: No link element found for chunk .../components_<hash>._.css` as an
// unhandledRejection, and the edit silently failed to apply — you had to reload
// the page manually to pick it up.
//
// Repro shape (see the fixture): a `dynamic(ssr:false)` shell renders one of a
// few `React.lazy` routes that import an overlapping pool of CSS-module
// components, so Turbopack emits per-route MERGED AGGREGATE css chunks
// (`components_<hash>._.css`). Route 1 owns component C4 (which Route 0 does
// not). Navigating into Route 1 and back to Route 0 unmounts C4, and
// `unloadChunk` removes its aggregate's <link> — but the chunk list stays
// subscribed. Editing `C4.module.css` then produced a 'total' chunk update for
// the now-unlinked aggregate; `reloadChunk` found zero <link>s and rejected
// (the 'total' branch of `applyChunkListUpdate` discards the promise, so it
// surfaced as an unhandledRejection). The fix loads the chunk instead, so the
// edit applies.
test.describe('css-hmr-unmounted-chunk', () => {
  const next = createNextApp({
    source: 'test/development/css-hmr-unmounted-chunk/css-hmr-unmounted-chunk.test.ts',
    setup: {
      patchFileDelay: 500,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isTurbopack) {
    test('skipped on non-Turbopack environments', () => {})
    return
  }

  test('applies a CSS edit for an unmounted route without erroring or needing a manual reload', async ({
    browser,
  }) => {
    const browserErrors: string[] = []
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('pageerror', (err) => browserErrors.push(String(err?.message ?? err)))
      },
    })

    // Wait for the ssr:false shell + default route (R0) to mount.
    await browser.locator('#route').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#route').first()).toContainText('Route 0', { timeout: 3_000 })

    // Navigate into R1 (mounts it, links its CSS chunks) then back to R0.
    // R1 owns C4, which R0 does not — so leaving R1 unmounts C4 and removes its
    // merged CSS aggregate's <link>.
    await browser.locator('#btn-R1').first().click()
    await browser.locator('#route').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#route').first()).toContainText('Route 1', { timeout: 3_000 })
    await browser.locator('#btn-R0').first().click()
    await browser.locator('#route').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#route').first()).toContainText('Route 0', { timeout: 3_000 })

    const cliOutputBefore = (await next.get<string>('cliOutput')).length

    // Edit a CSS module owned by the now-unmounted R1. This is the edit that
    // threw before the fix.
    const unmountedCssPath = 'components/C4.module.css'
    const originalUnmountedCss = await next.call<string>('readFile', unmountedCssPath)

    // Also edit a CSS module used by the currently-mounted R0 (C0). Waiting for
    // this visible change to hot-apply gives the (buggy) C4 'total' update time
    // to round-trip, and proves HMR is still alive afterwards.
    const mountedCssPath = 'components/C0.module.css'
    const originalMountedCss = await next.call<string>('readFile', mountedCssPath)

    try {
      await next.patchFile(
        unmountedCssPath,
        originalUnmountedCss.replace('color: red', 'color: blue')
      )
      await next.patchFile(mountedCssPath, originalMountedCss.replace('color: red', 'color: green'))

      // The mounted component's edit hot-applies (HMR is processing updates).
      await expect
        .poll(
          () => browser.evaluate(`window.getComputedStyle(document.getElementById('c0')).color`),
          { timeout: 10_000 }
        )
        .toBe('rgb(0, 128, 0)')

      // The unmounted-chunk edit must NOT have thrown the unlinked-chunk error.
      const newCliOutput = (await next.get<string>('cliOutput')).slice(cliOutputBefore)
      expect(newCliOutput).not.toContain('No link element found for chunk')
      expect(browserErrors.join('\n')).not.toContain('No link element found for chunk')

      // The edit is applied (the fix re-links the now-unlinked chunk with the
      // fresh CSS), so revisiting the route shows the updated color — without a
      // manual reload.
      await browser.locator('#btn-R1').first().click()
      await expect
        .poll(
          () => browser.evaluate(`window.getComputedStyle(document.getElementById('c4')).color`),
          { timeout: 10_000 }
        )
        .toBe('rgb(0, 0, 255)')
    } finally {
      await next.patchFile(unmountedCssPath, originalUnmountedCss)
      await next.patchFile(mountedCssPath, originalMountedCss)
    }
  })
})
