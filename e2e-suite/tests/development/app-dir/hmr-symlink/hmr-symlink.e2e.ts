// Ported from test/development/app-dir/hmr-symlink/hmr-symlink.test.ts
import { AsyncResource } from 'node:async_hooks'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// The source retries this block for 3 s, but one `waitForNoRedbox()` takes 5 s,
// so it only ever runs once.
async function expectHeadingWithoutRedbox(browser: Browser, text: string) {
  await overlay(browser).waitForNoRedbox()
  await expect(browser.locator('h1').first()).toHaveText(text)
}

// This tests file symlinks, but not directory symlinks. Directory symlinks are
// known to break route manifest generation:
// https://github.com/vercel/next.js/discussions/77463
test.describe('HMR symlinks', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-symlink/hmr-symlink.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('tracks updates to symlinked target', async ({ browser }) => {
    await openPage(browser, next, '/symlink-link')

    await expect(browser.locator('h1').first()).toHaveText('This is the symlink target')

    await next.patchFile(
      'app/symlink-target/page.tsx',
      (content) => content!.replace('symlink target', 'updated symlink target'),
      // `patchFile` calls back outside this test's async context, where e2e
      // cancels locator steps.
      AsyncResource.bind(() =>
        expectHeadingWithoutRedbox(browser, 'This is the updated symlink target')
      )
    )
  })

  test(
    'tracks updates to the symlink',
    {
      skip:
        !(isTurbopack || process.env.NEXT_RSPACK) &&
        'This works in Turbopack and Rspack, but is broken in webpack!',
    },
    async ({ browser }) => {
      await openPage(browser, next, '/symlink-link')

      await expect(browser.locator('h1').first()).toHaveText('This is the symlink target')

      try {
        await next.call('symlink', 'app/symlink-target2/page.tsx', 'app/symlink-link/page.tsx')
        await expectHeadingWithoutRedbox(browser, 'This is the second symlink target')
      } finally {
        await next.call('symlink', 'app/symlink-target/page.tsx', 'app/symlink-link/page.tsx')
      }
    }
  )

  test(
    'tracks updates to the middle of a symlink chain',
    { skip: !isTurbopack && 'This works in Turbopack, but is broken in webpack!' },
    async ({ browser }) => {
      await openPage(browser, next, '/symlink-chain')

      await expect(browser.locator('h1').first()).toHaveText('This is the symlink target')

      try {
        await next.call('symlink', 'app/symlink-target2/page.tsx', 'app/symlink-link/page.tsx')
        await expectHeadingWithoutRedbox(browser, 'This is the second symlink target')
      } finally {
        await next.call('symlink', 'app/symlink-target/page.tsx', 'app/symlink-link/page.tsx')
      }
    }
  )
})
