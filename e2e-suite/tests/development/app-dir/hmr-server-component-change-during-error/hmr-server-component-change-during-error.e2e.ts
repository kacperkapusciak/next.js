// Ported from test/development/app-dir/hmr-server-component-change-during-error/hmr-server-component-change-during-error.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The fix and the built HMR hash synchronization are in the Turbopack dev server.
test.describe('hmr-server-component-change-during-error', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/hmr-server-component-change-during-error/hmr-server-component-change-during-error.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('applies a server component change made while another route had an error', async ({
    browser,
  }) => {
    // Each update result the page was sent: refresh hash and error count.
    const builds: Array<{ hash: number; errors: number }> = []
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'built') {
              builds.push({
                hash: Number(message.hash),
                errors: message.errors.length,
              })
            }
          })
        })
      },
    })
    await expect(browser.locator('#value')).toHaveText('one')

    const route = await next.call<string>('readFile', 'app/api/route-with-error/route.ts')
    await next.patchFile('app/api/route-with-error/route.ts', `import './missing'\n${route}`)
    expect((await fetch(next.url + '/api/route-with-error')).status).toBe(500)
    await expect.poll(() => builds.at(-1)?.errors, { timeout: 3_000 }).toBeGreaterThan(0)
    const hashBefore = builds.at(-1)!.hash

    // Wait for the change to be observed and flushed while the route's error
    // blocks announcing it. `built.hash` advances in the same turn as
    // `handleServerComponentChanges`, and `built` is sent right after
    // `flushServerComponentChanges`.
    await next.patchFile('app/value.ts', `export const value = 'two'\n`)
    await expect(async () => {
      if (!builds.some((b) => b.errors > 0 && b.hash > hashBefore)) {
        // If `serverChanged` arrived after the edit's `end`, trigger another
        // `end` so `flushServerComponentChanges` runs and emits `built`.
        await fetch(next.url + '/api/route-with-error')
      }
      expect(builds.some((b) => b.errors > 0 && b.hash > hashBefore)).toBe(true)
    }).toPass({ timeout: 3_000 })

    await next.patchFile('app/api/route-with-error/route.ts', route)
    expect((await fetch(next.url + '/api/route-with-error')).status).toBe(200)
    // The change is announced by the next update that ends without errors.
    const buildsBefore = builds.length
    await next.patchFile('app/api/route-with-error/route.ts', `${route}\n// edited\n`)
    await expect
      .poll(() => builds.slice(buildsBefore).map((b) => b.errors), { timeout: 3_000 })
      .toContain(0)

    await expect(browser.locator('#value')).toHaveText('two', { timeout: 3_000 })
  })
})
